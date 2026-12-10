using System.Data;
using Dapper.Contrib.Extensions;

namespace Shop.Ads;

public sealed class CreativeStore(IDbConnection adConnection)
{
    public Task<int> CreateAsync(CreativeDbModel creative) => adConnection.InsertAsync(creative);

    public Task<int> CreateManyAsync(List<CreativeDbModel> creatives) => adConnection.InsertAsync(creatives);

    public Task<int> CreateBatchAsync(CreativeDbModel[] creatives) => adConnection.InsertAsync(creatives);

    public Task<bool> RenameAsync(CreativeDbModel creative) => adConnection.UpdateAsync(creative);

    public Task<bool> RemoveLayoutAsync(LayoutDbModel layout) => adConnection.DeleteAsync(layout);

    public Task<CreativeDbModel?> FindAsync(int id) => adConnection.GetAsync<CreativeDbModel>(id);

    public Task<IEnumerable<AdNote>> ListNotesAsync() => adConnection.GetAllAsync<AdNote>();
}
