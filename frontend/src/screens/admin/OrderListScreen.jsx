import { useState } from 'react';
import { Form } from 'react-bootstrap';
import { FaReceipt } from 'react-icons/fa';
import Message from '../../components/Message';
import Loader from '../../components/Loader';
import Meta from '../../components/Meta';
import Paginate from '../../components/Paginate';
import EmptyState from '../../components/EmptyState';
import OrdersTable from '../../components/OrdersTable';
import { useGetOrdersQuery } from '../../slices/ordersApiSlice';
import { errorMessage } from '../../utils/format';

const STATUSES = [
  'pending',
  'paid',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
];

const OrderListScreen = () => {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, error } = useGetOrdersQuery({
    page,
    status: status || undefined,
  });

  return (
    <>
      <Meta title='Orders · Admin' />
      <div className='d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2'>
        <h1 className='h3 mb-0'>Orders</h1>
        <Form.Select
          aria-label='Filter by status'
          style={{ maxWidth: 220 }}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value=''>All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Form.Select>
      </div>
      {isLoading ? (
        <Loader />
      ) : error ? (
        <Message variant='danger'>{errorMessage(error)}</Message>
      ) : data.orders.length === 0 ? (
        <EmptyState icon={<FaReceipt />} title='No orders here yet' />
      ) : (
        <div aria-busy={isFetching}>
          <OrdersTable orders={data.orders} showUser />
          <Paginate pages={data.pages} page={data.page} onSelect={setPage} />
        </div>
      )}
    </>
  );
};

export default OrderListScreen;
