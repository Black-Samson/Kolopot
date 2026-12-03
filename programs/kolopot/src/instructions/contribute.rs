use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::{
    constants::*,
    error::KolopotError,
    events::Contributed,
    state::{Circle, CircleStatus},
};

#[derive(Accounts)]
pub struct Contribute<'info> {
    pub member: Signer<'info>,

    #[account(
        mut,
        seeds = [CIRCLE_SEED, circle.admin.as_ref(), &circle.circle_id.to_le_bytes()],
        bump = circle.bump,
        has_one = mint,
    )]
    pub circle: Account<'info, Circle>,

    pub mint: Account<'info, Mint>,

    /// The member's own token account the contribution comes from.
    #[account(
        mut,
        token::mint = mint,
        token::authority = member,
    )]
    pub member_token_account: Account<'info, TokenAccount>,

    #[account(
        mut,
        associated_token::mint = mint,
        associated_token::authority = circle,
        associated_token::token_program = token_program,
    )]
    pub vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn handle_contribute(ctx: Context<Contribute>) -> Result<()> {
    let member = ctx.accounts.member.key();
    let circle = &ctx.accounts.circle;

    require!(
        circle.status == CircleStatus::Active,
        KolopotError::CircleNotActive
    );
    let index = circle
        .member_index(&member)
        .ok_or(KolopotError::NotMember)?;
    require!(!circle.has_paid(index), KolopotError::AlreadyPaidThisRound);

    let amount = circle.contribution_amount;
    token::transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.member_token_account.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.member.to_account_info(),
            },
        ),
        amount,
        ctx.accounts.mint.decimals,
    )?;

    let circle = &mut ctx.accounts.circle;
    let bit = Circle::member_bit(index).ok_or(KolopotError::MathOverflow)?;
    circle.paid_mask |= bit;

    emit!(Contributed {
        circle: circle.key(),
        member,
        round: circle.current_round,
        amount,
        paid_mask: circle.paid_mask,
    });
    Ok(())
}
