use anchor_lang::prelude::*;

/// Seed prefix for the Circle PDA: ["circle", admin, circle_id (u64 LE)].
#[constant]
pub const CIRCLE_SEED: &[u8] = b"circle";

/// Smallest allowed circle (a "circle" of one is just a deposit).
#[constant]
pub const MIN_MEMBERS: u8 = 2;

/// Largest allowed circle. Also bounds `paid_mask` (u32) and the account size.
#[constant]
pub const MAX_MEMBERS: u8 = 20;
