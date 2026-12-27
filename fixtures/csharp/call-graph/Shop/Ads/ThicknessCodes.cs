using System.Data;

namespace Shop.Ads;

public sealed class ThicknessCodes
{
    private readonly CodeList list;

    public ThicknessCodes()
    {
        this.list = new CodeList("SELECT code FROM ads.thickness");
    }

    public Task<IEnumerable<string>> LoadAsync(IDbConnection connection) => this.list.LoadAsync(connection);
}
