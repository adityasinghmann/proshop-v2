import { Badge } from 'react-bootstrap';

const STYLES = {
  pending: ['warning', 'dark', 'Awaiting payment'],
  paid: ['info', 'dark', 'Paid'],
  shipped: ['primary', undefined, 'Shipped'],
  delivered: ['success', 'dark', 'Delivered'],
  cancelled: ['secondary', undefined, 'Cancelled'],
  refunded: ['danger', undefined, 'Refunded'],
};

export const statusLabel = (status, paymentMethod) =>
  status === 'pending' && paymentMethod === 'CashOnDelivery'
    ? 'Confirmed (pay on delivery)'
    : (STYLES[status]?.[2] ?? status);

const OrderStatusBadge = ({ status, paymentMethod }) => {
  const [bg, text] = STYLES[status] ?? ['secondary'];
  return (
    <Badge bg={bg} text={text} className='status-badge'>
      {statusLabel(status, paymentMethod)}
    </Badge>
  );
};

export default OrderStatusBadge;
