// Modified by the Folia project, 2026-12-31. See CHANGES.
// Constrained instructions are resolved before retrieval. Ambiguous restrictions fail closed.
export function intent(q){
 const s=q.trim().toLowerCase().replace(/\s+/g,' ');
 if(/(?:不要|不需|无需|不准|不看|别看|别读|不要看|禁止|请勿|不引用).{0,7}(?:文件|项目|文稿|附件|上下文|源码)|without (?:files|context)|no attachments?|no context/.test(s))return 'none';
 const choices=[];
 if(/选中|选区|所选|高亮的|selection|selected (?:text|passage|lines)/.test(s))choices.push('selection');
 if(/(?:当前|这个|本|正在编辑的|已打开的)(?:的)?(?:文件|源文件|\.tex)|current file|active file|this file/.test(s))choices.push('file');
 if(/编译(?:器)?(?:的)?(?:报错|错误|日志)|(?:看|分析|检查|解释)(?:一下)?(?:报错|错误日志)|compil(?:e|er|ation) (?:errors?|logs?)/.test(s))choices.push('errors');
 if(choices.length>1)return 'ambiguous';
 if(choices.length)return choices[0];
 if(/只(?:看|读|用|参考|检查|分析|搜索|检索|限|查看|查)|仅(?:看|读|用|限|参考|查看)|\bonly\b/.test(s))return 'ambiguous';
 return 'project';
}
