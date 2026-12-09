import { Table, Button } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import OrderStatusBadge from './OrderStatusBadge';
import { formatDate, formatPrice, shortId } from '../utils/format';

const OrdersTable = ({ orders, showUser = false }) => (
  <Table hover responsive className='table-sm'>
    <thead>
      <tr>
        <th>Order</th>
        {showUser && <th>Customer</th>}
        <th>Date</th>
        <th>Total</th>
        <th>Status</th>
        <th>
          <span className='visually-hidden'>Details</span>
        </th>
      </tr>
    </thead>
    <tbody>
      {orders.map((order) => (
        <tr key={order._id}>
          <td className='mono'>{shortId(order._id)}</td>
          {showUser && <td>{order.user?.name ?? 'deleted user'}</td>}
          <td className='mono'>{formatDate(order.createdAt)}</td>
          <td className='mono'>{formatPrice(order.totalPrice)}</td>
          <td>
            <OrderStatusBadge
              status={order.status}
              paymentMethod={order.paymentMethod}
            />
          </td>
          <td className='text-end'>
            <Button
              as={Link}
              to={`/order/${order._id}`}
              size='sm'
              variant='outline-light'
            >
              Details
            </Button>
          </td>
        </tr>
      ))}
    </tbody>
  </Table>
);

export default OrdersTable;
