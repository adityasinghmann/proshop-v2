import { useEffect, useState } from 'react';

/** Counts down to the stock reservation deadline of an unpaid order. */
const ReservationTimer = ({ expiresAt, onExpire }) => {
  const deadline = new Date(expiresAt).getTime();
  const [left, setLeft] = useState(() => deadline - Date.now());

  useEffect(() => {
    const t = setInterval(() => {
      const ms = deadline - Date.now();
      setLeft(ms);
      if (ms <= 0) {
        clearInterval(t);
        onExpire?.();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [deadline, onExpire]);

  if (left <= 0) return <span>Your reservation has expired.</span>;
  const m = Math.floor(left / 60000);
  const s = Math.floor((left % 60000) / 1000);
  return (
    <span role='timer' aria-live='off'>
      Items reserved for{' '}
      <strong className='font-mono'>
        {m}:{String(s).padStart(2, '0')}
      </strong>
    </span>
  );
};

export default ReservationTimer;
