use anchor_lang::prelude::*;

#[error_code]
pub enum KolopotError {
    #[msg("This circle is not open for new members")]
    CircleNotOpen,
    #[msg("This circle is not active")]
    CircleNotActive,
    #[msg("This circle is already full")]
    CircleFull,
    #[msg("This wallet is already a member of the circle")]
    AlreadyMember,
    #[msg("This wallet is not a member of the circle")]
    NotMember,
    #[msg("This member has already paid for the current round")]
    AlreadyPaidThisRound,
    #[msg("Not every member has paid for the current round yet")]
    RoundNotComplete,
    #[msg("This circle has not completed all of its rounds yet")]
    CircleNotCompleted,
    #[msg("A circle must have between 2 and 20 members")]
    InvalidMemberCount,
    #[msg("Contribution amount must be greater than zero and the pot must fit in a u64")]
    InvalidAmount,
    #[msg("Round period must be greater than zero seconds")]
    InvalidPeriod,
    #[msg("The vault still holds tokens")]
    VaultNotEmpty,
    #[msg("The payout account does not belong to this round's recipient")]
    WrongRecipient,
    #[msg("Arithmetic overflow")]
    MathOverflow,
}
