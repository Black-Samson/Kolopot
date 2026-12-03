use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::{
    constants::*,
    error::KolopotError,
    events::{CircleCompleted, PaidOut},
    state::{Circle, CircleStatus},
};

/// Permissionless: anyone may send this once every member has paid.
/// Funds can only ever go to `members[current_round]`, so the caller gains nothing.
#[derive(Accounts)]
pub struct Payout<'info> {
    #[account(
        mut,
        seeds = [CIRCLE_SEED, circle.admin.as_ref(), &circle.circle_id.to_le_bytes()],
        bump = circle.bump,
        has_one = mint,
    )]
    pub circle: Account<'info, Circle>,

    pub mint: Account<'info, Mint>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = circle,
        associated_token::token_program = token_program,
    )]
    pub vault: Account<'info, TokenAccount>,

    /// Must be a token account of `mint` owned by `members[current_round]`
    /// (checked in the handler so the error is `WrongRecipient`).
    #[account(mut)]
    pub recipient_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn handle_payout(ctx: Context<Payout>) -> Result<()> {
    let circle = &ctx.accounts.circle;

    require!(
        circle.status == CircleStatus::Active,
        KolopotError::CircleNotActive
    );
    require!(circle.round_complete(), KolopotError::RoundNotComplete);

    let round = circle.current_round;
    let recipient = *circle
        .members
        .get(usize::from(round))
        .ok_or(KolopotError::WrongRecipient)?;
    let recipient_ta = &ctx.accounts.recipient_token_account;
    require_keys_eq!(recipient_ta.owner, recipient, KolopotError::WrongRecipient);
    require_keys_eq!(recipient_ta.mint, circle.mint, KolopotError::WrongRecipient);

    let member_count = u64::try_from(circle.members.len()).map_err(|_| KolopotError::MathOverflow)?;
    let amount = circle
        .contribution_amount
        .checked_mul(member_count)
        .ok_or(KolopotError::MathOverflow)?;

    // The vault is owned by the circle PDA, so the program signs with the PDA's seeds.
    let circle_id_bytes = circle.circle_id.to_le_bytes();
    let signer_seeds: &[&[&[u8]]] = &[&[
        CIRCLE_SEED,
        circle.admin.as_ref(),
        &circle_id_bytes,
        &[circle.bump],
    ]];
    token::transfer_checked(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.vault.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.recipient_token_account.to_account_info(),
                authority: ctx.accounts.circle.to_account_info(),
            },
            signer_seeds,
        ),
        amount,
        ctx.accounts.mint.decimals,
    )?;

    let circle = &mut ctx.accounts.circle;
    circle.paid_mask = 0;
    circle.current_round = round.checked_add(1).ok_or(KolopotError::MathOverflow)?;
    circle.round_start_ts = Clock::get()?.unix_timestamp;

    emit!(PaidOut {
        circle: circle.key(),
        recipient,
        round,
        amount,
    });

    if usize::from(circle.current_round) == circle.members.len() {
        circle.status = CircleStatus::Completed;
        emit!(CircleCompleted {
            circle: circle.key(),
        });
    }
    Ok(())
}
