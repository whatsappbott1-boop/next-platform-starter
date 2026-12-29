interface Report {
  readonly to: string;
  readonly subject: string;
  /** First line of the mail: asks the player what happened. */
  readonly question: string;
  readonly error: Error;
  readonly version: string;
  readonly system: string;
}

/** Longer addresses are refused by some mail apps. */
const STACK_LENGTH = 900;

/** A ready-made mail. It says what broke and on which system, and nothing about the player. */
export function crashMail({ to, subject, question, error, version, system }: Report): string {
  const body = [question, '', '', '---', `${version} · ${system}`, `${error.name}: ${error.message.slice(0, 300)}`, (error.stack ?? '').slice(0, STACK_LENGTH)];
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.join('\r\n'))}`;
}
