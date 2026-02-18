import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import Navbar from '@/components/Navbar';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Clock, MapPin, Phone, Package, CheckCircle, Truck, ChefHat } from 'lucide-react';

type OrderStatus = 'pending' | 'confirmed' | 'preparing' | 'delivered' | 'cancelled';

interface OrderItem {
  id: string;
  food_item_name: string;
  quantity: number;
  food_item_price: number;
  subtotal: number;
}

interface Order {
  id: string;
  created_at: string;
  status: OrderStatus;
  total_amount: number;
  delivery_address: string;
  phone: string;
  notes?: string;
  order_items?: OrderItem[];
}

const statusConfig: Record<OrderStatus, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; icon: any }> = {
  pending: { label: 'Pending', variant: 'secondary', icon: Clock },
  confirmed: { label: 'Confirmed', variant: 'default', icon: Package },
  preparing: { label: 'Preparing', variant: 'default', icon: ChefHat },
  delivered: { label: 'Delivered', variant: 'outline', icon: CheckCircle },
  cancelled: { label: 'Cancelled', variant: 'destructive', icon: Clock },
};

export default function Orders() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [orders, setOrders] = useState<Order[]>([]);

  const { data: initialOrders, isLoading } = useQuery({
    queryKey: ['user-orders', user?.id],
    queryFn: async () => {
      if (!user) return [];

      const { data: ordersData } = await supabase
        .from('orders')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (!ordersData) return [];

      const ordersWithItems = await Promise.all(
        ordersData.map(async (order) => {
          const { data: items } = await supabase
            .from('order_items')
            .select('*')
            .eq('order_id', order.id);

          return { ...order, order_items: items || [] };
        })
      );

      return ordersWithItems;
    },
    enabled: !!user,
  });

  useEffect(() => {
    if (initialOrders) {
      setOrders(initialOrders);
    }
  }, [initialOrders]);

  // Set up realtime subscription
  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel('orders-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'orders',
          filter: `user_id=eq.${user.id}`,
        },
        async (payload) => {
          console.log('Order update received:', payload);

          if (payload.eventType === 'INSERT') {
            const { data: items } = await supabase
              .from('order_items')
              .select('*')
              .eq('order_id', payload.new.id);

            setOrders((prev) => [{ ...payload.new as Order, order_items: items || [] }, ...prev]);
          } else if (payload.eventType === 'UPDATE') {
            setOrders((prev) =>
              prev.map((order) =>
                order.id === payload.new.id
                  ? { ...order, ...payload.new as Order }
                  : order
              )
            );
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      navigate('/auth');
    }
  }, [user, navigate]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="container py-8">
          <p className="text-center text-muted-foreground">Loading orders...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="container py-8">
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2">My Orders</h1>
          <p className="text-muted-foreground">Track your order history and current orders</p>
        </div>

        {orders.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Package className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              <p className="text-lg font-medium mb-2">No orders yet</p>
              <p className="text-muted-foreground">Start ordering delicious food from our menu!</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            {orders.map((order) => {
              const StatusIcon = statusConfig[order.status].icon;
              return (
                <Card key={order.id} className="overflow-hidden">
                  <CardHeader className="bg-muted/50">
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          Order #{order.id.slice(0, 8)}
                          <Badge variant={statusConfig[order.status].variant}>
                            <StatusIcon className="w-3 h-3 mr-1" />
                            {statusConfig[order.status].label}
                          </Badge>
                        </CardTitle>
                        <CardDescription className="flex items-center gap-1 mt-1">
                          <Clock className="w-3 h-3" />
                          {new Date(order.created_at).toLocaleString()}
                        </CardDescription>
                      </div>
                      <div className="text-2xl font-bold text-primary">
                        ${Number(order.total_amount).toFixed(2)}
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="pt-6">
                    {/* Delivery Info */}
                    <div className="grid md:grid-cols-2 gap-4 mb-6">
                      <div className="flex gap-3">
                        <MapPin className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium mb-1">Delivery Address</p>
                          <p className="text-sm text-muted-foreground">{order.delivery_address}</p>
                        </div>
                      </div>
                      <div className="flex gap-3">
                        <Phone className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium mb-1">Contact</p>
                          <p className="text-sm text-muted-foreground">{order.phone}</p>
                        </div>
                      </div>
                    </div>

                    {order.notes && (
                      <div className="mb-6 p-3 bg-muted/50 rounded-lg">
                        <p className="text-sm font-medium mb-1">Order Notes</p>
                        <p className="text-sm text-muted-foreground">{order.notes}</p>
                      </div>
                    )}

                    <Separator className="my-4" />

                    {/* Order Items */}
                    <div>
                      <p className="text-sm font-medium mb-3">Order Items</p>
                      <div className="space-y-2">
                        {order.order_items?.map((item) => (
                          <div
                            key={item.id}
                            className="flex justify-between items-center py-2 px-3 bg-muted/30 rounded-md"
                          >
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-medium text-muted-foreground">
                                {item.quantity}x
                              </span>
                              <span className="text-sm">{item.food_item_name}</span>
                            </div>
                            <span className="text-sm font-medium">
                              ${Number(item.subtotal).toFixed(2)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Order Timeline */}
                    <div className="mt-6 pt-6 border-t">
                      <p className="text-sm font-medium mb-4">Order Status</p>
                      <div className="flex items-center justify-between relative">
                        <div className="absolute top-5 left-0 right-0 h-0.5 bg-muted -z-10" />
                        <div
                          className="absolute top-5 left-0 h-0.5 bg-primary transition-all duration-500 -z-10"
                          style={{
                            width:
                              order.status === 'pending'
                                ? '0%'
                                : order.status === 'confirmed'
                                ? '33%'
                                : order.status === 'preparing'
                                ? '66%'
                                : order.status === 'delivered'
                                ? '100%'
                                : '0%',
                          }}
                        />
                        {['pending', 'confirmed', 'preparing', 'delivered'].map(
                          (status, index) => {
                            const isActive =
                              ['pending', 'confirmed', 'preparing', 'delivered'].indexOf(
                                order.status
                              ) >= index;
                            const Icon = statusConfig[status as OrderStatus].icon;
                            return (
                              <div key={status} className="flex flex-col items-center">
                                <div
                                  className={`w-10 h-10 rounded-full flex items-center justify-center mb-2 transition-colors ${
                                    isActive
                                      ? 'bg-primary text-primary-foreground'
                                      : 'bg-muted text-muted-foreground'
                                  }`}
                                >
                                  <Icon className="w-5 h-5" />
                                </div>
                                <p className="text-xs text-center max-w-20">
                                  {statusConfig[status as OrderStatus].label}
                                </p>
                              </div>
                            );
                          }
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
