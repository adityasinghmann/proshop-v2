import { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Form, Button, Row, Col } from 'react-bootstrap';
import { toast } from 'react-toastify';
import Message from '../../components/Message';
import Loader from '../../components/Loader';
import FormContainer from '../../components/FormContainer';
import Meta from '../../components/Meta';
import {
  useGetProductDetailsQuery,
  useUpdateProductMutation,
  useUploadProductImageMutation,
} from '../../slices/productsApiSlice';
import { errorMessage } from '../../utils/format';

const EMPTY = {
  name: '',
  price: 0,
  image: '',
  brand: '',
  category: '',
  countInStock: 0,
  description: '',
};

const ProductEditScreen = () => {
  const { id: productId } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const {
    data: product,
    isLoading,
    error,
  } = useGetProductDetailsQuery(productId);
  const [updateProduct, { isLoading: saving }] = useUpdateProductMutation();
  const [uploadProductImage, { isLoading: uploading }] =
    useUploadProductImageMutation();

  useEffect(() => {
    if (product) {
      setForm(
        Object.fromEntries(
          Object.keys(EMPTY).map((k) => [k, product[k] ?? EMPTY[k]])
        )
      );
    }
  }, [product]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submitHandler = async (e) => {
    e.preventDefault();
    try {
      await updateProduct({
        productId,
        ...form,
        price: Number(form.price),
        countInStock: Number(form.countInStock),
      }).unwrap();
      toast.success('Product saved');
      navigate('/admin/productlist');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const uploadFileHandler = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024)
      return toast.error('Images must be 2 MB or smaller');
    const formData = new FormData();
    formData.append('image', file);
    try {
      const res = await uploadProductImage(formData).unwrap();
      setForm((f) => ({ ...f, image: res.image }));
      toast.success('Image uploaded');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <Meta title='Edit product · Admin' />
      <Link
        to='/admin/productlist'
        className='btn btn-link px-0 mb-3 text-body-secondary'
      >
        ← Back to products
      </Link>
      <FormContainer>
        <h1 className='h3 mb-4'>Edit product</h1>
        {isLoading ? (
          <Loader />
        ) : error ? (
          <Message variant='danger'>{errorMessage(error)}</Message>
        ) : (
          <Form onSubmit={submitHandler}>
            <Form.Group className='mb-3' controlId='name'>
              <Form.Label>Name</Form.Label>
              <Form.Control
                required
                maxLength={120}
                value={form.name}
                onChange={set('name')}
              />
            </Form.Group>
            <Row>
              <Col>
                <Form.Group className='mb-3' controlId='price'>
                  <Form.Label>Price (USD)</Form.Label>
                  <Form.Control
                    type='number'
                    min='0'
                    step='0.01'
                    required
                    value={form.price}
                    onChange={set('price')}
                  />
                </Form.Group>
              </Col>
              <Col>
                <Form.Group className='mb-3' controlId='countInStock'>
                  <Form.Label>Stock</Form.Label>
                  <Form.Control
                    type='number'
                    min='0'
                    step='1'
                    required
                    value={form.countInStock}
                    onChange={set('countInStock')}
                  />
                </Form.Group>
              </Col>
            </Row>
            <Form.Group className='mb-3' controlId='image'>
              <Form.Label>Image URL</Form.Label>
              <Form.Control
                required
                value={form.image}
                onChange={set('image')}
              />
            </Form.Group>
            <Form.Group className='mb-3' controlId='imageFile'>
              <Form.Label>…or upload (jpg, png, webp · max 2 MB)</Form.Label>
              <Form.Control
                type='file'
                accept='image/jpeg,image/png,image/webp'
                onChange={uploadFileHandler}
              />
              {uploading && <Loader size='sm' label='Uploading…' />}
            </Form.Group>
            {form.image && (
              <img
                src={form.image}
                alt=''
                className='product-hero-img mb-3'
                style={{ maxHeight: 200 }}
              />
            )}
            <Row>
              <Col>
                <Form.Group className='mb-3' controlId='brand'>
                  <Form.Label>Brand</Form.Label>
                  <Form.Control
                    required
                    maxLength={60}
                    value={form.brand}
                    onChange={set('brand')}
                  />
                </Form.Group>
              </Col>
              <Col>
                <Form.Group className='mb-3' controlId='category'>
                  <Form.Label>Category</Form.Label>
                  <Form.Control
                    required
                    maxLength={60}
                    value={form.category}
                    onChange={set('category')}
                  />
                </Form.Group>
              </Col>
            </Row>
            <Form.Group className='mb-4' controlId='description'>
              <Form.Label>Description</Form.Label>
              <Form.Control
                as='textarea'
                rows={4}
                required
                maxLength={5000}
                value={form.description}
                onChange={set('description')}
              />
            </Form.Group>
            <div className='d-grid'>
              <Button type='submit' size='lg' disabled={saving || uploading}>
                {saving ? 'Saving…' : 'Save product'}
              </Button>
            </div>
          </Form>
        )}
      </FormContainer>
    </>
  );
};

export default ProductEditScreen;
