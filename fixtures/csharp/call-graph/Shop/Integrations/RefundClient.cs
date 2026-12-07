namespace Shop.Integrations;

public sealed class RefundClient(HttpClient http, string refundUrl)
{
    public Task<HttpResponseMessage> RefundAsync() => http.DeleteAsync(refundUrl);
}
