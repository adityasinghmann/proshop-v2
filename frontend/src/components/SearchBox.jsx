import { useState } from 'react';
import { Form, InputGroup, Button } from 'react-bootstrap';
import { useNavigate, useParams } from 'react-router-dom';
import { FaSearch } from 'react-icons/fa';

const SearchBox = () => {
  const navigate = useNavigate();
  const { keyword: urlKeyword } = useParams();
  const [keyword, setKeyword] = useState(urlKeyword || '');

  const submitHandler = (e) => {
    e.preventDefault();
    const q = keyword.trim().slice(0, 64);
    navigate(q ? `/search/${encodeURIComponent(q)}` : '/');
  };

  return (
    <Form
      onSubmit={submitHandler}
      className='search-box my-2 my-lg-0 me-lg-3'
      role='search'
    >
      <InputGroup size='sm'>
        <Form.Control
          type='search'
          name='q'
          aria-label='Search products'
          maxLength={64}
          onChange={(e) => setKeyword(e.target.value)}
          value={keyword}
          placeholder='Search switches, keycaps…'
        />
        <Button type='submit' variant='primary' aria-label='Search'>
          <FaSearch />
        </Button>
      </InputGroup>
    </Form>
  );
};

export default SearchBox;
