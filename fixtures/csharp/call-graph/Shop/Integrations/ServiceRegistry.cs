namespace Shop.Integrations;

public sealed class ServiceRegistry
{
    public void Register()
    {
        this.AddHttpClient<PaymentGatewayClient>(client => client.BaseAddress = new Uri("https://payments.example.com"));
        this.AddHttpClient("search", client => client.BaseAddress = new Uri("http://search-service/"));
    }
}
