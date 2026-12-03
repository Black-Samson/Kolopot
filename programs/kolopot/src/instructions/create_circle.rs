use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{Mint, Token, TokenAccount},
};

use crate::{
    constants::*,
    error::KolopotError,
    events::CircleCreated,
    state::{Circle, CircleStatus},
};

#[derive(Accounts)]
#[instruction(circle_id: u64)]
pub struct CreateCircle<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        init,
        payer = admin,
        space = 8 + Circle::INIT_SPACE,
        seeds = [CIRCLE_SEED, admin.key().as_ref(), &circle_id.to_le_bytes()],
        bump
    )]
    pub circle: Account<'info, Circle>,

    /// Contribution token (USDC in the app).
    pub mint: Account<'info, Mint>,

    /// The pot: the circle PDA's associated token account for `mint`.
    /// Only the program (signing as the circle PDA) can move funds out of it.
    #[account(
        init,
        payer = admin,
        associated_token::mint = mint,
        associated_token::authority = circle,
        associated_token::token_program = token_program,
    )]
    pub vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_circle(
    ctx: Context<CreateCircle>,
    circle_id: u64,
    contribution_amount: u64,
    max_members: u8,
    period_seconds: i64,
) -> Result<()> {
    require!(
        (MIN_MEMBERS..=MAX_MEMBERS).contains(&max_members),
        KolopotError::InvalidMemberCount
    );
    require!(contribution_amount > 0, KolopotError::InvalidAmount);
    // The full pot (amount * members) must be representable, or payout could never succeed.
    contribution_amount
        .checked_mul(u64::from(max_members))
        .ok_or(KolopotError::InvalidAmount)?;
    require!(period_seconds > 0, KolopotError::InvalidPeriod);

    let circle = &mut ctx.accounts.circle;
    circle.admin = ctx.accounts.admin.key();
    circle.circle_id = circle_id;
    circle.mint = ctx.accounts.mint.key();
    circle.contribution_amount = contribution_amount;
    circle.max_members = max_members;
    circle.members = Vec::new();
    circle.period_seconds = period_seconds;
    circle.round_start_ts = 0;
    circle.current_round = 0;
    circle.paid_mask = 0;
    circle.status = CircleStatus::Open;
    circle.bump = ctx.bumps.circle;

    emit!(CircleCreated {
        circle: circle.key(),
        admin: circle.admin,
        circle_id,
        mint: circle.mint,
        contribution_amount,
        max_members,
        period_seconds,
    });
    Ok(())
}
