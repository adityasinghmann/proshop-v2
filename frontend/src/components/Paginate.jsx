import { Pagination } from 'react-bootstrap';
import { Link } from 'react-router-dom';

const defaultHref = ({ page, isAdmin, keyword }) =>
  isAdmin
    ? `/admin/productlist/${page}`
    : keyword
      ? `/search/${encodeURIComponent(keyword)}/page/${page}`
      : `/page/${page}`;

const Paginate = ({
  pages,
  page,
  isAdmin = false,
  keyword = '',
  hrefFor,
  onSelect,
}) => {
  if (!pages || pages <= 1) return null;
  return (
    <Pagination className='mt-4 justify-content-center' aria-label='Pagination'>
      {[...Array(pages).keys()].map((x) => {
        const n = x + 1;
        const props = onSelect
          ? { onClick: () => onSelect(n) }
          : {
              as: Link,
              to: hrefFor
                ? hrefFor(n)
                : defaultHref({ page: n, isAdmin, keyword }),
            };
        return (
          <Pagination.Item key={n} active={n === page} {...props}>
            {n}
          </Pagination.Item>
        );
      })}
    </Pagination>
  );
};

export default Paginate;
