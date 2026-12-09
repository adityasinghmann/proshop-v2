import { Helmet } from 'react-helmet-async';

const SITE = 'Kartel';
const DEFAULT_DESCRIPTION =
  'Mechanical keyboards, switches, keycaps and desk gear for developers. Tactile gear for people who type for a living.';

const Meta = ({
  title,
  description = DEFAULT_DESCRIPTION,
  image = '/og-image.png',
}) => {
  const fullTitle = title
    ? `${title} · ${SITE}`
    : `${SITE} · Tactile gear for people who type for a living`;
  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name='description' content={description} />
      <meta property='og:title' content={fullTitle} />
      <meta property='og:description' content={description} />
      <meta property='og:image' content={image} />
    </Helmet>
  );
};

export default Meta;
