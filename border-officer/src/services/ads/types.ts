/** `earned`: grant the reward. `dismissed`: closed early. `unavailable`: no ad, carry on. */
export type RewardOutcome = 'earned' | 'dismissed' | 'unavailable';

/**
 * The only thing the game knows about ads. No method ever rejects or waits forever, so a
 * missing network, a missing ad or a refused consent can never block the game.
 */
export interface AdsService {
  /** Gathers consent, starts the ad SDK and loads the first ad. Safe to call again. */
  prepare(): Promise<void>;
  /** Shows a rewarded ad that the player asked for. */
  showRewarded(): Promise<RewardOutcome>;
  /** Whether the player must be offered a way to change their consent. */
  hasPrivacyOptions(): Promise<boolean>;
  openPrivacyOptions(): Promise<void>;
}
