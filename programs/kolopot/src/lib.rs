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
}
