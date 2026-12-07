using System.Net.Http.Json;
using Shop.Api.Orders;

namespace Shop.Api.Checkout;

/// <summary>結帳：存訂單、向金流請款、記付款。</summary>
public sealed class CheckoutService(IOrderRepository orders, PaymentRepository payments, HttpClient paymentGateway)
{
    /// <summary>下單並向金流請款。</summary>
    /// <param name="order">要結帳的訂單</param>
    /// <returns>非同步完成</returns>
    public async Task PlaceAsync(Order order)
    {
        await orders.SaveAsync(order);
        await paymentGateway.PostAsJsonAsync("https://payments.example.com/v1/charges", new { order.Id, order.Total });
        await payments.InsertAsync(order.Id, order.Total);
    }
}
