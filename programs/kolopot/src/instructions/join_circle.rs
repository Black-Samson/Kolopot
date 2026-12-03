use anchor_lang::prelude::*;

use crate::{
    constants::*,
    error::KolopotError,
    events::MemberJoined,
    state::{Circle, CircleStatus},
};

#[derive(Accounts)]
pub struct JoinCircle<'info> {
    pub member: Signer<'info>,

    #[account(
        mut,
        seeds = [CIRCLE_SEED, circle.admin.as_ref(), &circle.circle_id.to_le_bytes()],
        bump = circle.bump,
    )]
    pub circle: Account<'info, Circle>,
}

pub fn handle_join_circle(ctx: Context<JoinCircle>) -> Result<()> {
    let member = ctx.accounts.member.key();
    let circle = &mut ctx.accounts.circle;

    // Most specific reason first: a circle becomes Active the moment it fills, so
    // checking status first would hide "already a member" and "full" behind "not open".
    require!(
        circle.member_index(&member).is_none(),
        KolopotError::AlreadyMember
    );
    require!(
        circle.members.len() < usize::from(circle.max_members),
        KolopotError::CircleFull
    );
    require!(circle.status == CircleStatus::Open, KolopotError::CircleNotOpen);

    let slot = u8::try_from(circle.members.len()).map_err(|_| KolopotError::MathOverflow)?;
    circle.members.push(member);

    let circle_started = circle.members.len() == usize::from(circle.max_members);
    if circle_started {
        circle.status = CircleStatus::Active;
        circle.round_start_ts = Clock::get()?.unix_timestamp;
    }

    emit!(MemberJoined {
        circle: circle.key(),
        member,
        slot,
        circle_started,
    });
    Ok(())
}
