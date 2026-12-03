use anchor_lang::prelude::*;
use anchor_spl::token::{self, CloseAccount, Mint, Token, TokenAccount};

use crate::{
    constants::*,
    error::KolopotError,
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

    pub token_program: Program<'info, Token>,
}

pub fn handle_close_circle(ctx: Context<CloseCircle>) -> Result<()> {
    let circle = &ctx.accounts.circle;

    require!(
        circle.status == CircleStatus::Completed,
        KolopotError::CircleNotCompleted
    );
    require!(ctx.accounts.vault.amount == 0, KolopotError::VaultNotEmpty);

    // Close the vault token account; its rent goes to the admin. Signed by the circle PDA.
    let circle_id_bytes = circle.circle_id.to_le_bytes();
    let signer_seeds: &[&[&[u8]]] = &[&[
        CIRCLE_SEED,
        circle.admin.as_ref(),
        &circle_id_bytes,
        &[circle.bump],
    ]];
    token::close_account(CpiContext::new_with_signer(
        ctx.accounts.token_program.key(),
        CloseAccount {
            account: ctx.accounts.vault.to_account_info(),
            destination: ctx.accounts.admin.to_account_info(),
            authority: ctx.accounts.circle.to_account_info(),
        },
        signer_seeds,
    ))?;
    Ok(())
}
