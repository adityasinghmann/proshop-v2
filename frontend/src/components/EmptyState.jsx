const EmptyState = ({ icon, title, children }) => (
  <div className='empty-state'>
    {icon}
    <h2 className='h5 text-white'>{title}</h2>
    {children && <div className='mt-2'>{children}</div>}
  </div>
);

export default EmptyState;
