import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Users, ShoppingBag, DollarSign, Calendar, ChevronDown, ChevronUp } from 'lucide-react';
import { format } from 'date-fns';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { exportToCSV } from '@/lib/csvExport';
import { toast } from 'sonner';
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from '@/components/ui/pagination';

interface Customer {
  id: string;
  full_name: string | null;
  phone: string | null;
  address: string | null;
  created_at: string;
  orders: any[];
  totalSpent: number;
  orderCount: number;
  avgOrderValue: number;
  lastOrderDate: string | null;
}

export function CustomerManagement() {
  const [expandedCustomers, setExpandedCustomers] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const customersPerPage = 10;

  const { data: customers, isLoading } = useQuery({
    queryKey: ['customers-management'],
    queryFn: async () => {
      // Fetch all profiles
      const { data: profiles } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });

      if (!profiles) return [];

      // Fetch all orders for these customers
      const { data: orders } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .in('user_id', profiles.map(p => p.id));

      // Process customer data
      const customersData: Customer[] = profiles.map((profile) => {
        const customerOrders = orders?.filter(o => o.user_id === profile.id) || [];
        const totalSpent = customerOrders.reduce((sum, order) => sum + Number(order.total_amount), 0);
        const orderCount = customerOrders.length;
        const avgOrderValue = orderCount > 0 ? totalSpent / orderCount : 0;
        const lastOrder = customerOrders.length > 0 
          ? customerOrders.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
          : null;

        return {
          id: profile.id,
          full_name: profile.full_name,
          phone: profile.phone,
          address: profile.address,
          created_at: profile.created_at,
          orders: customerOrders.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
          totalSpent,
          orderCount,
          avgOrderValue,
          lastOrderDate: lastOrder?.created_at || null,
        };
      });

      return customersData;
    },
  });

  const toggleCustomerExpanded = (customerId: string) => {
    setExpandedCustomers((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(customerId)) {
        newSet.delete(customerId);
      } else {
        newSet.add(customerId);
      }
      return newSet;
    });
  };

  const getStatusColor = (status: string) => {
    const colors = {
      pending: 'secondary',
      confirmed: 'default',
      preparing: 'default',
      delivered: 'outline',
      cancelled: 'destructive',
    };
    return colors[status as keyof typeof colors] || 'secondary';
  };

  if (isLoading) {
    return (
      <div className="py-8 text-center text-muted-foreground">
        Loading customers...
      </div>
    );
  }

  // Calculate summary stats
  const totalCustomers = customers?.length || 0;
  const totalRevenue = customers?.reduce((sum, c) => sum + c.totalSpent, 0) || 0;
  const avgLifetimeValue = totalCustomers > 0 ? totalRevenue / totalCustomers : 0;
  const activeCustomers = customers?.filter(c => c.orderCount > 0).length || 0;

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Customers</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalCustomers}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Customers</CardTitle>
            <ShoppingBag className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{activeCustomers}</div>
            <p className="text-xs text-muted-foreground">With orders</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${totalRevenue.toFixed(2)}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Lifetime Value</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">${avgLifetimeValue.toFixed(2)}</div>
          </CardContent>
        </Card>
      </div>

      {/* Customers Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Customer List</CardTitle>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (!customers || customers.length === 0) {
                toast.error('No customers to export');
                return;
              }
              const exportData = customers.map((customer) => ({
                Name: customer.full_name || 'Anonymous',
                Phone: customer.phone || 'Not provided',
                Address: customer.address || 'Not provided',
                'Total Orders': customer.orderCount,
                'Lifetime Value': customer.totalSpent.toFixed(2),
                'Avg Order Value': customer.avgOrderValue.toFixed(2),
                'Last Order': customer.lastOrderDate ? format(new Date(customer.lastOrderDate), 'MMM dd, yyyy') : 'Never',
                'Joined': format(new Date(customer.created_at), 'MMM dd, yyyy'),
              }));
              exportToCSV(exportData, 'customers');
              toast.success('Customers exported successfully');
            }}
          >
            Export CSV
          </Button>
        </CardHeader>
        <CardContent>
          {customers?.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground">
              No customers found
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {customers?.slice((currentPage - 1) * customersPerPage, currentPage * customersPerPage).map((customer) => (
                <Collapsible
                  key={customer.id}
                  open={expandedCustomers.has(customer.id)}
                  onOpenChange={() => toggleCustomerExpanded(customer.id)}
                >
                  <Card>
                    <CardContent className="pt-6">
                      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                        <div className="flex-1 space-y-2">
                          <div className="flex items-center gap-2">
                            <Users className="w-4 h-4 text-muted-foreground" />
                            <span className="font-semibold">{customer.full_name || 'Anonymous'}</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Calendar className="w-3 h-3" />
                            Joined {format(new Date(customer.created_at), 'MMM dd, yyyy')}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-4 text-center">
                          <div>
                            <p className="text-xs text-muted-foreground">Orders</p>
                            <p className="text-lg font-bold">{customer.orderCount}</p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Lifetime Value</p>
                            <p className="text-lg font-bold text-primary">${customer.totalSpent.toFixed(2)}</p>
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Avg Order</p>
                            <p className="text-lg font-bold">${customer.avgOrderValue.toFixed(2)}</p>
                          </div>
                        </div>

                        <CollapsibleTrigger asChild>
                          <Button variant="ghost" size="icon">
                            {expandedCustomers.has(customer.id) ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </Button>
                        </CollapsibleTrigger>
                      </div>

                      <CollapsibleContent className="mt-4 pt-4 border-t space-y-4">
                        {/* Customer Details */}
                        <div className="grid md:grid-cols-2 gap-4 p-4 bg-muted/50 rounded-lg">
                          <div>
                            <p className="text-sm font-medium text-muted-foreground">Phone</p>
                            <p className="text-sm">{customer.phone || 'Not provided'}</p>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-muted-foreground">Address</p>
                            <p className="text-sm">{customer.address || 'Not provided'}</p>
                          </div>
                          {customer.lastOrderDate && (
                            <div>
                              <p className="text-sm font-medium text-muted-foreground">Last Order</p>
                              <p className="text-sm">{format(new Date(customer.lastOrderDate), 'MMM dd, yyyy')}</p>
                            </div>
                          )}
                        </div>

                        {/* Order History */}
                        <div>
                          <h4 className="text-sm font-semibold mb-3">Order History</h4>
                          {customer.orders.length === 0 ? (
                            <p className="text-sm text-muted-foreground text-center py-4">
                              No orders yet
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {customer.orders.map((order) => (
                                <div
                                  key={order.id}
                                  className="flex items-center justify-between p-3 bg-background border border-border rounded-md"
                                >
                                  <div className="flex-1">
                                    <div className="flex items-center gap-2">
                                      <Badge variant={getStatusColor(order.status) as any}>
                                        {order.status}
                                      </Badge>
                                      <span className="text-sm text-muted-foreground">
                                        {format(new Date(order.created_at), 'MMM dd, yyyy HH:mm')}
                                      </span>
                                    </div>
                                    <div className="text-xs text-muted-foreground mt-1">
                                      {order.order_items?.length || 0} items
                                    </div>
                                  </div>
                                  <div className="text-right">
                                    <p className="font-bold">${Number(order.total_amount).toFixed(2)}</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </CollapsibleContent>
                    </CardContent>
                  </Card>
                </Collapsible>
              ))}
            </div>
            {customers && customers.length > customersPerPage && (
              <Pagination className="mt-6">
                <PaginationContent>
                  <PaginationItem>
                    <PaginationPrevious 
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      className={currentPage === 1 ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                    />
                  </PaginationItem>
                  {Array.from({ length: Math.ceil(customers.length / customersPerPage) }, (_, i) => i + 1).map((page) => (
                    <PaginationItem key={page}>
                      <PaginationLink
                        onClick={() => setCurrentPage(page)}
                        isActive={currentPage === page}
                        className="cursor-pointer"
                      >
                        {page}
                      </PaginationLink>
                    </PaginationItem>
                  ))}
                  <PaginationItem>
                    <PaginationNext 
                      onClick={() => setCurrentPage(p => Math.min(Math.ceil(customers.length / customersPerPage), p + 1))}
                      className={currentPage === Math.ceil(customers.length / customersPerPage) ? 'pointer-events-none opacity-50' : 'cursor-pointer'}
                    />
                  </PaginationItem>
                </PaginationContent>
              </Pagination>
            )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
