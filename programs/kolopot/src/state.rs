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

    /// Bit for member `index` in `paid_mask`, or None if out of range.
    pub fn member_bit(index: usize) -> Option<u32> {
        1u32.checked_shl(u32::try_from(index).ok()?)
    }

    pub fn has_paid(&self, index: usize) -> bool {
        Self::member_bit(index).is_some_and(|bit| self.paid_mask & bit != 0)
    }

    /// True when every member has paid this round.
    pub fn round_complete(&self) -> bool {
        let n = self.members.len();
        // Mask with the lowest n bits set; n <= 20 so this never fails in practice.
        let full_mask = Self::member_bit(n).and_then(|b| b.checked_sub(1));
        n > 0 && full_mask == Some(self.paid_mask)
    }
}
