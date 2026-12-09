import { useState } from 'react';
import { Row, Col, ButtonGroup, Button, Table } from 'react-bootstrap';
import Loader from '../../components/Loader';
import Message from '../../components/Message';
import Meta from '../../components/Meta';
import BarChart from '../../components/BarChart';
import OrderStatusBadge from '../../components/OrderStatusBadge';
import { useGetAnalyticsQuery } from '../../slices/ordersApiSlice';
import { errorMessage, formatPrice } from '../../utils/format';

const RANGES = [7, 30, 90];

const Kpi = ({ label, value }) => (
  <div className='panel kpi h-100'>
    <div className='label'>{label}</div>
    <div className='value'>{value}</div>
  </div>
);

const AnalyticsScreen = () => {
  const [days, setDays] = useState(30);
  const { data, isLoading, isFetching, error } = useGetAnalyticsQuery(days);

  return (
    <>
      <Meta title='Analytics · Admin' />
      <div className='d-flex justify-content-between align-items-center mb-4 flex-wrap gap-2'>
        <h1 className='h3 mb-0'>Sales analytics</h1>
        <ButtonGroup aria-label='Date range'>
          {RANGES.map((r) => (
            <Button
              key={r}
              variant={r === days ? 'primary' : 'outline-light'}
              onClick={() => setDays(r)}
              aria-pressed={r === days}
            >
              {r} days
            </Button>
          ))}
        </ButtonGroup>
      </div>
      {isLoading ? (
        <Loader />
      ) : error ? (
        <Message variant='danger'>{errorMessage(error)}</Message>
      ) : (
        <div aria-busy={isFetching}>
          <Row xs={2} md={4} className='g-3 mb-4'>
            <Col>
              <Kpi label='Revenue' value={formatPrice(data.summary.revenue)} />
            </Col>
            <Col>
              <Kpi label='Paid orders' value={data.summary.paidOrders} />
            </Col>
            <Col>
              <Kpi
                label='Avg. order value'
                value={formatPrice(data.summary.averageOrderValue)}
              />
            </Col>
            <Col>
              <Kpi
                label='Paid / placed'
                value={`${data.summary.conversionRate}%`}
              />
            </Col>
          </Row>
          <div className='panel mb-4'>
            <h2 className='h6 eyebrow'>Revenue per day (UTC)</h2>
            <BarChart data={data.revenueByDay} />
          </div>
          <Row className='g-4'>
            <Col lg={7}>
              <div className='panel h-100'>
                <h2 className='h6 eyebrow'>Top products</h2>
                {data.topProducts.length === 0 ? (
                  <p className='text-body-secondary mb-0'>
                    No paid orders in this range.
                  </p>
                ) : (
                  <Table className='table-sm mb-0'>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Units</th>
                        <th>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topProducts.map((p) => (
                        <tr key={p.productId}>
                          <td>
                            <img src={p.image} alt='' className='thumb me-2' />
                            {p.name}
                          </td>
                          <td className='mono'>{p.qty}</td>
                          <td className='mono'>{formatPrice(p.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
              </div>
            </Col>
            <Col lg={5}>
              <div className='panel h-100'>
                <h2 className='h6 eyebrow'>Orders by status</h2>
                {Object.keys(data.statusBreakdown).length === 0 ? (
                  <p className='text-body-secondary mb-0'>
                    No orders in this range.
                  </p>
                ) : (
                  Object.entries(data.statusBreakdown).map(
                    ([status, count]) => (
                      <div key={status} className='summary-row'>
                        <OrderStatusBadge status={status} />
                        <span className='font-mono'>{count}</span>
                      </div>
                    )
                  )
                )}
              </div>
            </Col>
          </Row>
        </div>
      )}
    </>
  );
};

export default AnalyticsScreen;
