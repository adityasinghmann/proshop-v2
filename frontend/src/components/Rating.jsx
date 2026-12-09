import { FaStar, FaStarHalfAlt, FaRegStar } from 'react-icons/fa';

const Rating = ({ value = 0, text }) => {
  const stars = [1, 2, 3, 4, 5].map((i) =>
    value >= i ? (
      <FaStar key={i} />
    ) : value >= i - 0.5 ? (
      <FaStarHalfAlt key={i} />
    ) : (
      <FaRegStar key={i} />
    )
  );
  return (
    <div className='rating'>
      <span
        className='rating-stars'
        role='img'
        aria-label={`Rated ${Number(value).toFixed(1)} out of 5`}
      >
        {stars}
      </span>
      {text && <span className='rating-text'>{text}</span>}
    </div>
  );
};

export default Rating;
