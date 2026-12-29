using Moq;
using Shop.Stock;
using Xunit;

namespace Shop.Tests.Levels;

public sealed class StockLevelTests
{
    [Fact]
    public void CountAll_WithFixedSource() => new StockCounter(new FixedStockSource()).CountAll("A1");

    [Fact]
    public void CountAll_WithDefaultSource() => new StockCounter().CountAll("A1");

    [Fact]
    public void CountAll_WithRemoteSource() => new StockCounter(new RemoteStockSource()).CountAll("A1");

    [Fact]
    public void CountAll_WithMockedSource()
    {
        var source = new Mock<IStockSource>();

        new StockCounter(source.Object).CountAll("A1");
    }

    [Fact]
    public void CountAll_WithMockWhileTheRealOneExists()
    {
        var unused = new RemoteStockSource();
        var source = new Mock<IStockSource>();

        new StockCounter(source.Object).CountAll("A1");
    }

    [Fact]
    public void Warm_WithoutAddress() => StockSetup.Warm(null);

    [Fact]
    public void Warm_WithAddress() => StockSetup.Warm("stock.local");

    [Fact]
    public Task Get_WithRealClient() => new HttpClient().GetAsync("http://stock.local");

    [Fact]
    public Task Get_WithCannedReply() => new HttpClient(new CannedReply()).GetAsync("http://stock.local");

    [Fact]
    public Task Load_WithReplyFromAnotherMethod() => new StockApi(CreateReply()).Load();

    private static HttpMessageHandler CreateReply() => new CannedReply();
}
