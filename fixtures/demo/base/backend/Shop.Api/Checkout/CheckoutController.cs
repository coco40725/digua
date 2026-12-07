using Shop.Api.Orders;
using Shop.Api.Web;

namespace Shop.Api.Checkout;

/// <summary>結帳的 REST API。</summary>
[Route("checkout")]
public sealed class CheckoutController(CheckoutService service) : ControllerBase
{
    /// <summary>POST /checkout：下單並付款。</summary>
    /// <param name="order">request body 的訂單</param>
    /// <returns>非同步完成</returns>
    [HttpPost("")]
    public Task Place(Order order) => service.PlaceAsync(order);
}
