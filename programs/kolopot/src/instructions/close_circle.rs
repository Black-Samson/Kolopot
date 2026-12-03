use anchor_lang::prelude::*;
use anchor_spl::token::{self, CloseAccount, Mint, Token, TokenAccount, TransferChecked};

use crate::{
    constants::*,
    error::KolopotError,
    events::CircleClosed,
    state::{Circle, CircleStatus},
};

#[derive(Accounts)]
pub struct CloseCircle<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    /// `close = admin` returns the circle account's rent to the admin.
    #[account(
        mut,
        seeds = [CIRCLE_SEED, circle.admin.as_ref(), &circle.circle_id.to_le_bytes()],
        bump = circle.bump,
        has_one = admin,
        has_one = mint,
        close = admin,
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

    /// Receives any tokens left in the vault. Must already exist; the client can
    /// prepend an idempotent "create associated token account" instruction.
    #[account(
        mut,
        token::mint = mint,
        token::authority = admin,
    )]
    pub admin_token_account: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn handle_close_circle(ctx: Context<CloseCircle>) -> Result<()> {
    let circle = &ctx.accounts.circle;

    // Open: nobody can have contributed yet (contribute needs Active), so closing is safe
    // even if members have joined. Active: members' money is in play, so never.
    require!(
        matches!(circle.status, CircleStatus::Open | CircleStatus::Completed),
        KolopotError::CircleNotClosable
    );

    // The vault is owned by the circle PDA, so the program signs with the PDA's seeds.
    let circle_id_bytes = circle.circle_id.to_le_bytes();
    let signer_seeds: &[&[&[u8]]] = &[&[
        CIRCLE_SEED,
        circle.admin.as_ref(),
        &circle_id_bytes,
        &[circle.bump],
    ]];

    // Sweep stray tokens (sent straight to the vault, outside contribute) to the admin.
    // The token program refuses to close an account that still holds tokens.
    let leftover = ctx.accounts.vault.amount;
    if leftover > 0 {
        token::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.vault.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.admin_token_account.to_account_info(),
                    authority: ctx.accounts.circle.to_account_info(),
                },
                signer_seeds,
            ),
            leftover,
            ctx.accounts.mint.decimals,
        )?;
    }

    // Close the vault; its rent goes to the admin. `close = admin` then closes the circle.
    token::close_account(CpiContext::new_with_signer(
        ctx.accounts.token_program.key(),
        CloseAccount {
            account: ctx.accounts.vault.to_account_info(),
            destination: ctx.accounts.admin.to_account_info(),
            authority: ctx.accounts.circle.to_account_info(),
        },
        signer_seeds,
    ))?;

    emit!(CircleClosed {
        circle: circle.key(),
        swept_amount: leftover,
    });
    Ok(())
}
