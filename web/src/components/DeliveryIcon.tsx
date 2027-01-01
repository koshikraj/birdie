import type { MessageStatus } from '../api/types';

/** How far a message got, as ticks: one when it's sent, two when it's delivered, two green ones when it's answered. */
export type DeliveryMark = 'sent' | 'delivered' | 'answered' | 'retrying' | 'failed';

export function markOf(status: MessageStatus, problem: boolean): DeliveryMark {
  if (status === 'failed') return 'failed';
  if (status === 'queued' && problem) return 'retrying';
  if (status === 'replied') return 'answered';
  if (status === 'delivered') return 'delivered';
  return 'sent';
}

/** Decorative unless it has a label: where the status isn't written next to it, pass one. */
export function DeliveryIcon({ mark, label }: { mark: DeliveryMark; label?: string }) {
  const named = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
  return (
    <svg {...named} viewBox="0 0 20 14" width="20" height="14" className={'ticks ticks-' + mark}>
      {label && <title>{label}</title>}
      {mark === 'failed' || mark === 'retrying' ? (
        <>
          <circle cx="10" cy="7" r="5.8" className="ticks-ring" />
          <path d="M10 4v3.4" className="ticks-bang" />
          <circle cx="10" cy="9.9" r="0.95" className="ticks-point" />
        </>
      ) : mark === 'sent' ? (
        <path d="M5 7.5l3.2 3.2L15 3.6" />
      ) : (
        <path d="M1.5 7.5l3.2 3.2L11.5 3.6M9.2 10.1l.6.6 6.8-7.1" />
      )}
    </svg>
  );
}
