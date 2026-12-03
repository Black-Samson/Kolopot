use anchor_lang::prelude::*;

#[event]
pub struct CircleCreated {
    pub circle: Pubkey,
    pub admin: Pubkey,
    pub circle_id: u64,
    pub mint: Pubkey,
    pub contribution_amount: u64,
    pub max_members: u8,
    pub period_seconds: i64,
}

#[event]
pub struct MemberJoined {
    pub circle: Pubkey,
    pub member: Pubkey,
    /// Position in the payout order (0-based).
    pub slot: u8,
    /// True if this join filled the circle and started round 0.
    pub circle_started: bool,
}

#[event]
pub struct Contributed {
    pub circle: Pubkey,
    pub member: Pubkey,
    pub round: u8,
    pub amount: u64,
    pub paid_mask: u32,
}

#[event]
pub struct PaidOut {
    pub circle: Pubkey,
    pub recipient: Pubkey,
    pub round: u8,
    pub amount: u64,
}

#[event]
pub struct CircleCompleted {
    pub circle: Pubkey,
}

#[event]
pub struct CircleClosed {
    pub circle: Pubkey,
    /// Stray tokens sent from the vault to the admin before closing (usually 0).
    pub swept_amount: u64,
}
