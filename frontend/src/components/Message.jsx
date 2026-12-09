import { Alert } from 'react-bootstrap';

const Message = ({ variant = 'info', children, className }) => (
  <Alert
    variant={variant}
    className={className}
    role={variant === 'danger' ? 'alert' : 'status'}
  >
    {children}
  </Alert>
);

export default Message;
