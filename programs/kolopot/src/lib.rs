pub mod constants;
pub mod error;
pub mod events;
pub mod instructions;
pub mod state;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

declare_id!("GZdgwNqrftaedYB3rNPXnXU2ivHoTrR874Fpw5aN7bKz");

#[program]
pub mod kolopot {
    use super::*;

    pub fn create_circle(
        ctx: Context<CreateCircle>,
        circle_id: u64,
        contribution_amount: u64,
        max_members: u8,
        period_seconds: i64,
    ) -> Result<()> {
        instructions::create_circle::handle_create_circle(
            ctx,
            circle_id,
            contribution_amount,
            max_members,
            period_seconds,
        )
    }

    pub fn join_circle(ctx: Context<JoinCircle>) -> Result<()> {
        instructions::join_circle::handle_join_circle(ctx)
    }

    pub fn contribute(ctx: Context<Contribute>) -> Result<()> {
        instructions::contribute::handle_contribute(ctx)
    }

    pub fn payout(ctx: Context<Payout>) -> Result<()> {
        instructions::payout::handle_payout(ctx)
    }

    pub fn close_circle(ctx: Context<CloseCircle>) -> Result<()> {
        instructions::close_circle::handle_close_circle(ctx)
    }
}
