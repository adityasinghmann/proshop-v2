import { useState, useEffect } from 'react';
import { Form, Button } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import FormContainer from '../components/FormContainer';
import CheckoutSteps from '../components/CheckoutSteps';
import Meta from '../components/Meta';
import { savePaymentMethod } from '../slices/cartSlice';

const PaymentScreen = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const cart = useSelector((state) => state.cart);
  const [paymentMethod, setPaymentMethod] = useState(
    cart.paymentMethod || 'PayPal'
  );

  useEffect(() => {
    if (!cart.shippingAddress.address) navigate('/shipping');
  }, [navigate, cart.shippingAddress]);

  const submitHandler = (e) => {
    e.preventDefault();
    dispatch(savePaymentMethod(paymentMethod));
    navigate('/placeorder');
  };

  return (
    <>
      <Meta title='Payment' />
      <CheckoutSteps step1 step2 step3 />
      <FormContainer>
        <h1 className='h3 mb-4'>Payment method</h1>
        <Form onSubmit={submitHandler}>
          <fieldset>
            <legend className='visually-hidden'>Select a payment method</legend>
            <Form.Check
              className='mb-3'
              type='radio'
              id='PayPal'
              name='paymentMethod'
              value='PayPal'
              label='PayPal or card (sandbox)'
              checked={paymentMethod === 'PayPal'}
              onChange={(e) => setPaymentMethod(e.target.value)}
            />
            <Form.Check
              className='mb-4'
              type='radio'
              id='CashOnDelivery'
              name='paymentMethod'
              value='CashOnDelivery'
              label='Cash on delivery'
              checked={paymentMethod === 'CashOnDelivery'}
              onChange={(e) => setPaymentMethod(e.target.value)}
            />
          </fieldset>
          <div className='d-grid'>
            <Button type='submit' size='lg'>
              Review order
            </Button>
          </div>
        </Form>
      </FormContainer>
    </>
  );
};

export default PaymentScreen;
