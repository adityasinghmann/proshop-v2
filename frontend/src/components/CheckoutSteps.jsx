import { Link } from 'react-router-dom';

const STEPS = [
  ['Sign in', '/login'],
  ['Shipping', '/shipping'],
  ['Payment', '/payment'],
  ['Review', '/placeorder'],
];

const CheckoutSteps = ({ step1, step2, step3, step4 }) => {
  const enabled = [step1, step2, step3, step4];
  const current = enabled.lastIndexOf(true);
  return (
    <nav aria-label='Checkout progress'>
      <ol className='checkout-steps'>
        {STEPS.map(([label, to], i) => (
          <li key={to}>
            {enabled[i] ? (
              <Link to={to} aria-current={i === current ? 'step' : undefined}>
                <span className='font-mono me-1'>0{i + 1}</span> {label}
              </Link>
            ) : (
              <span aria-disabled='true'>
                <span className='font-mono me-1'>0{i + 1}</span> {label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
};

export default CheckoutSteps;
