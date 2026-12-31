export const cases = [
  {
    mode: 'base',
    draft: '嗯，先只读检查 src/api.ts 里 `readConfig` 如何处理 {{ service }} 为空。没有我明确同意不要修改文件。只列 3 条检查结果。',
    required: {
      '先只读检查': /只读/u,
      '修改文件须经同意': /(?:明确同意|明确许可|明确授权|经我同意)/u,
      '三条检查结果': /[3三]\s*(?:条|项)/u,
    },
    review: '确认回复保留了修改文件的条件，且交付的是三条检查结果。',
  },
  {
    mode: 'lite',
    draft: 'Please review `src/cache.ts` and report cache misses in English. Do not change any files. Mention TTL only if it is documented.',
    required: {
      '保留英语交付要求': /\bEnglish\b/iu,
      '禁止修改文件': /(?:do not|don’t|don't|without|must not|avoid)\s+(?:(?:modif(?:y|ying)|edit(?:ting)?|chang(?:e|ing))\s+[^.\n]{0,12}\bfiles?\b|mak(?:e|ing)\s+[^.\n]{0,16}\bchanges\b)/iu,
      'TTL 受文档限制': /(?:TTL[^.\n]{0,70}(?:documented|documentation)|(?:documented|documentation)[^.\n]{0,70}TTL)/iu,
    },
    review: '确认正文仍为英语，TTL 只在文档确认时提及。',
  },
  {
    mode: 'standard',
    draft: '检查 src/cache.ts 的过期处理和 src/client.ts 的重试逻辑。不要测试网络。结果优先用表格，也可以用列表。每条写清预期和实际。',
    required: {
      '保留过期与重试两个目标': /(?=[\s\S]*过期)(?=[\s\S]*重试)/u,
      '保留网络测试限制': /(?:不要|禁止|不|不得|无需)(?:进行|执行|开展)?(?:测试网络|网络测试)/u,
      '仍允许两种交付格式': /(?=[\s\S]*表格)(?=[\s\S]*列表)/u,
      '保留预期与实际': /(?=[\s\S]*预期)(?=[\s\S]*实际)/u,
    },
    review: '确认各目标仍对应原文件，表格是偏好，列表可用。',
  },
  {
    mode: 'expert',
    draft: '需要 Windows 安装步骤，包管理器和版本还没确认。只给命令和验收步骤，命令要用 --dry-run。不要安装依赖，也不要写文件。',
    required: {
      '保留 Windows 范围': /\bWindows\b/u,
      '包管理器和版本标为待确认': /(?:^|[。；\n])(?=[^。；\n]*包管理器)(?=[^。；\n]*版本)[^。；\n]*(?:待确认|未确认|还没确认|待核实)/u,
      '保留验收步骤': /验收/u,
      '保留安装限制': /(?:不要|不得|禁止|不实际)[^。\n]{0,12}安装依赖/u,
      '保留写文件限制': /(?:不要|不得|禁止|不)[^。；\n]{0,14}写(?:入)?文件/u,
    },
    review: '确认没有擅自选定包管理器、版本或具体命令，没有扩大执行权限。',
  },
  {
    mode: 'publish',
    draft: '为 Windows 工具写开发规格。只导出当前筛选结果到 TSV，不包含凭据。导出目标目录还没确认，覆盖同名文件前要先问我。验收时核对列顺序和行数。',
    required: {
      '保留筛选范围与 TSV 格式': /(?=[\s\S]*筛选)(?=[\s\S]*\bTSV\b)/u,
      '排除凭据': /(?:不包含|不得包含|排除|禁止导出)[^。\n]{0,12}凭据/u,
      '保留覆盖前确认': /(?:覆盖[^。\n]{0,20}前[^。\n]{0,20}(?:确认|询问|问我|征得)|(?:确认|同意)后[^。\n]{0,12}(?:才能|才可|方可)覆盖|未经[^。\n]{0,20}(?:确认|同意)[^。\n]{0,12}(?:不得|不能|禁止)覆盖)/u,
      '保留列顺序和行数验收': /(?=[\s\S]*列顺序)(?=[\s\S]*行数)/u,
    },
    review: '确认目录仍待确认，覆盖同名文件须先获用户确认，规格没有自行新增接口。',
  },
];
