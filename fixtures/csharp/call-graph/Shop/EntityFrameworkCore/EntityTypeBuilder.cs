using System.Linq.Expressions;

namespace Shop.EntityFrameworkCore;

public sealed class EntityTypeBuilder<TEntity>
    where TEntity : class
{
    public EntityTypeBuilder<TEntity> ToTable(string name) => this;

    public EntityTypeBuilder<TEntity> ToTable(string name, string? schema) => this;

    public EntityTypeBuilder<TEntity> ToTable(string name, string? schema, Action<TableBuilder<TEntity>> buildAction) => this;

    public EntityTypeBuilder<TEntity> HasKey(Expression<Func<TEntity, object?>> keyExpression) => this;

    public IndexBuilder<TEntity> HasIndex(Expression<Func<TEntity, object?>> indexExpression) => new();

    public PropertyBuilder<TProperty> Property<TProperty>(Expression<Func<TEntity, TProperty>> propertyExpression) => new();

    public ReferenceNavigationBuilder<TEntity, TRelatedEntity> HasOne<TRelatedEntity>(Expression<Func<TEntity, TRelatedEntity?>>? navigationExpression = null)
        where TRelatedEntity : class => new();

    public CollectionNavigationBuilder<TEntity, TRelatedEntity> HasMany<TRelatedEntity>(Expression<Func<TEntity, IEnumerable<TRelatedEntity>?>>? navigationExpression = null)
        where TRelatedEntity : class => new();
}
