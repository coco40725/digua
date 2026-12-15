using Microsoft.CodeAnalysis.Operations;

namespace Digua.Extractor.CSharp.Collectors;

/// <summary>fluent 串接裡的一步：方法名稱和那次呼叫；Arguments 不含擴充方法的 this。</summary>
public sealed record FluentStep(string Name, IInvocationOperation Invocation)
{
    public IReadOnlyList<Microsoft.CodeAnalysis.IOperation> Arguments =>
        Invocation.Arguments.Skip(Invocation.TargetMethod.IsExtensionMethod ? 1 : 0).Select(argument => argument.Value).ToList();
}
