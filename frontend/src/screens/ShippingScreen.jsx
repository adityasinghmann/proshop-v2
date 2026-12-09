import { useState } from 'react';
import { Form, Button } from 'react-bootstrap';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import FormContainer from '../components/FormContainer';
import CheckoutSteps from '../components/CheckoutSteps';
import Meta from '../components/Meta';
import { saveShippingAddress } from '../slices/cartSlice';

const FIELDS = [
  ['address', 'Address', 'street-address', 200],
  ['city', 'City', 'address-level2', 100],
  ['postalCode', 'Postal code', 'postal-code', 20],
  ['country', 'Country', 'country-name', 60],
];

const ShippingScreen = () => {
  const { shippingAddress } = useSelector((state) => state.cart);
  const [form, setForm] = useState({
    address: shippingAddress.address || '',
    city: shippingAddress.city || '',
    postalCode: shippingAddress.postalCode || '',
    country: shippingAddress.country || '',
  });
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const submitHandler = (e) => {
    e.preventDefault();
    const trimmed = Object.fromEntries(
      Object.entries(form).map(([k, v]) => [k, v.trim()])
    );
    dispatch(saveShippingAddress(trimmed));
    navigate('/payment');
  };

  return (
    <>
      <Meta title='Shipping' />
      <CheckoutSteps step1 step2 />
      <FormContainer>
        <h1 className='h3 mb-4'>Shipping address</h1>
        <Form onSubmit={submitHandler}>
          {FIELDS.map(([key, label, autoComplete, max]) => (
            <Form.Group className='mb-3' controlId={key} key={key}>
              <Form.Label>{label}</Form.Label>
              <Form.Control
                type='text'
                required
                maxLength={max}
                autoComplete={autoComplete}
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              />
            </Form.Group>
          ))}
          <div className='d-grid'>
            <Button type='submit' size='lg'>
              Continue to payment
            </Button>
          </div>
        </Form>
      </FormContainer>
    </>
  );
};

export default ShippingScreen;
