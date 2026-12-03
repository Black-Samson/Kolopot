use anchor_lang::prelude::*;

use crate::constants::MAX_MEMBERS;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Debug, InitSpace)]
pub enum CircleStatus {
    /// Waiting for members to join.
    Open,
    /// Full; rounds of contributions and payouts are running.
    Active,
    /// Every member has received one payout.
    Completed,
}

/// One rotating savings circle. PDA seeds: ["circle", admin, circle_id (u64 LE)].
#[account]
#[derive(InitSpace)]
pub struct Circle {
    pub admin: Pubkey,
    pub circle_id: u64,
    /// Token mint for contributions (USDC in the app).
    pub mint: Pubkey,
    /// Amount each member pays per round, in mint base units (USDC: 6 decimals).
    pub contribution_amount: u64,
    pub max_members: u8,
    /// Payout order = join order.
    #[max_len(MAX_MEMBERS)]
    pub members: Vec<Pubkey>,
    pub period_seconds: i64,
    pub round_start_ts: i64,
    pub current_round: u8,
    /// Bit i set = members[i] has paid in the current round.
    pub paid_mask: u32,
    pub status: CircleStatus,
    pub bump: u8,
}

impl Circle {
    pub fn member_index(&self, key: &Pubkey) -> Option<usize> {
        self.members.iter().position(|m| m == key)
    }

    pub fn has_paid(&self, index: usize) -> bool {
        self.paid_mask & (1u32 << index) != 0
    }

    /// True when every member has paid this round.
    pub fn round_complete(&self) -> bool {
        let n = self.members.len() as u32;
        // n <= 20, so the shift cannot overflow.
        let full_mask = (1u32 << n) - 1;
        n > 0 && self.paid_mask == full_mask
    }
}
