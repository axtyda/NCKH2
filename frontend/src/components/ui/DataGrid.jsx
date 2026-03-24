/**
 * DataGrid — Material UI DataGrid wrapper
 */
import { DataGrid as MuiDataGrid } from '@mui/x-data-grid';

export function DataGrid({
  rows,
  columns,
  loading = false,
  pageSize = 10,
  rowsPerPageOptions = [10, 25, 50],
  onRowSelectionModelChange,
  ...rest
}) {
  return (
    <MuiDataGrid
      rows={rows}
      columns={columns}
      loading={loading}
      pageSize={pageSize}
      rowsPerPageOptions={rowsPerPageOptions}
      onRowSelectionModelChange={onRowSelectionModelChange}
      {...rest}
    />
  );
}
