namespace Shop.Ads;

public sealed class SharedCodes
{
    private readonly CodeList list = new("SELECT code FROM ads.shared");

    public CodeList GetList() => list;
}
