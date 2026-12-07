namespace Shop.Integrations;

public sealed class PaymentGatewayClient(HttpClient http)
{
    public Task<HttpResponseMessage> ChargeAsync(HttpContent charge) => http.PostAsync("v1/charges", charge);
}
