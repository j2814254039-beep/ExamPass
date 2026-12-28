import type { Bank, Question, Page } from '../../type/quiz.ts'
import type { ChapterNote } from '../../type/materials.ts'
import type { Data } from '../../type/data.ts'

export function example(): Bank {
  const questions: Question[] = [],
    pages: Page[] = []
  function add(
    stem: string,
    choices: string[],
    answer: string,
    explanation: string,
    type: Question['type'] = 'single_choice',
    derived = false,
    section = '栈的原理与操作',
  ) {
    const number = questions.length + 12
    const options = choices.map((text, i) => ({ id: String.fromCharCode(i + 65), text }))
    const id = 'P' + number
    pages.push({
      id,
      label: `第 ${number} 页`,
      text: derived ? explanation : [stem, ...options.map((x) => x.id + '. ' + x.text)].join('\n'),
    })
    if (!derived)
      pages.push({
        id: id + 'A',
        label: `第 ${number + 20} 页 · 参考答案`,
        text: `答案：${answer}\n解析：${explanation}`,
      })
    const info = {
      refs: [derived ? id : id + 'A'],
      origin: derived ? ('ai' as const) : ('material' as const),
    }
    questions.push({
      section,
      stem,
      options,
      type,
      source: { kind: derived ? 'derived' : 'original', refs: [id] },
      answer: { ...info, values: answer.split('|') },
      explanation: { ...info, text: explanation },
      rubric:
        type === 'short_answer'
          ? {
              ...info,
              criteria: [
                { criterion: '指出栈遵循后进先出', points: 2 },
                { criterion: '指出队列遵循先进先出', points: 2 },
              ],
            }
          : null,
    })
  }
  add(
    '将 3、5、8 依次压入空栈，执行一次出栈操作后，栈顶元素是多少？',
    ['3', '5', '8', '栈为空'],
    'B',
    '栈遵循后进先出原则。最后压入的 8 被弹出后，栈内从底到顶还剩 3、5，所以新的栈顶元素是 5。',
  )
  add(
    '以下哪一种数据结构最适合模拟排队买票的过程？',
    ['栈', '队列', '二叉树', '集合'],
    'B',
    '先到的人先买票，对应队列的先进先出规则。',
    'single_choice',
    false,
    '队列与典型应用',
  )
  add(
    '在普通队列中，新元素从队首插入。',
    [],
    '错误',
    '普通队列从队尾插入，从队首删除。',
    'true_false',
    true,
    '队列与典型应用',
  )
  add(
    '下列哪些场景适合使用栈？',
    ['函数的嵌套调用', '编辑器的撤销操作', '按到达顺序处理打印任务', '括号匹配'],
    'A|B|D',
    '嵌套调用、撤销、括号匹配都需要先处理最近一次保存的状态。按到达顺序打印适合用队列。',
    'multiple_choice',
    false,
    '栈的原理与操作',
  )
  add(
    '一个空队列依次入队 A、B、C，再出队一次。此时的队首元素是 ____。',
    [],
    'B',
    'A 最先入队也最先出队，B 成为新的队首。',
    'fill_blank',
    false,
    '队列与典型应用',
  )
  add(
    '栈和队列在删除元素的顺序上有什么区别？',
    [],
    '栈后进先出，队列先进先出。',
    '栈从栈顶删除最近加入的元素。普通队列从队首删除最早加入的元素。',
    'short_answer',
    false,
    '综合对比与进阶',
  )
  add(
    '在一个空栈上执行出栈操作，会发生什么？',
    ['上溢', '下溢', '扩容', '压栈'],
    'B',
    '从空栈取出元素称为下溢。向满栈继续插入才可能发生上溢。',
  )
  add(
    '栈是一种只能在一端进行插入和删除操作的线性表。',
    [],
    '正确',
    '这一端称为栈顶，另一端称为栈底。',
    'true_false',
  )
  add(
    '元素按 1、2、3 的顺序进栈，允许入栈与出栈交替进行。以下哪种出栈序列不可能出现？',
    ['1、2、3', '2、1、3', '3、1、2', '3、2、1'],
    'C',
    '若 3 最先出栈，则 1 和 2 均已入栈。2 在 1 的上面，所以必须先于 1 出栈。',
  )
  add(
    '使用数组存储循环队列时，下标从末尾回到开头通常使用什么运算？',
    ['取余', '乘法', '取绝对值', '向上取整'],
    'A',
    '若数组长度为 n，下一个位置为 (i + 1) % n，可以回到下标 0。',
    'single_choice',
    false,
    '队列与典型应用',
  )
  add(
    '链式队列在有足够内存时，可以按需增加结点。',
    [],
    '正确',
    '链式队列通过指针连接结点，可在入队时为新结点分配空间。',
    'true_false',
    true,
    '队列与典型应用',
  )
  add(
    '在带有栈顶指针的链栈中，执行一次出栈的时间复杂度为多少？',
    ['O(1)', 'O(log n)', 'O(n)', 'O(n²)'],
    'A',
    '只需读取并移除栈顶结点，更新栈顶指针。操作次数不随元素数量变化。',
    'single_choice',
    false,
    '综合对比与进阶',
  )
  add(
    '使用队列实现的经典图遍历算法是哪一种？',
    ['深度优先搜索', '广度优先搜索', '快速排序', '二分查找'],
    'B',
    '广度优先搜索按发现的先后顺序访问结点。使用队列可按层处理待访问的结点。',
    'single_choice',
    false,
    '队列与典型应用',
  )
  add(
    '双端队列允许在哪些位置进行插入和删除？',
    ['仅队首', '仅队尾', '队首和队尾', '任意位置'],
    'C',
    '双端队列允许在两端进行插入和删除。',
    'single_choice',
    false,
    '综合对比与进阶',
  )
  add(
    '一个初始为空的栈，依次执行入栈 2、入栈 7、出栈、入栈 4。此时栈中共有 ____ 个元素。',
    [],
    '2',
    '7 已被移除，栈中还剩 2 和 4，共两个元素。',
    'fill_blank',
  )
  const notes: ChapterNote[] = [
    {
      section: '栈的原理与操作',
      keywords: [{"term":"后进先出","kind":"concept"},{"term":"栈顶","kind":"focus"},{"term":"上下溢","kind":"trap"}],
      summary: '掌握后进先出（LIFO）原则、栈顶操作、上下溢与合法出栈序列判断。',
      topics: [
        {
          title: '栈的基本定义与性质',
          content: '栈是一种只能在一端（栈顶）进行插入和删除操作的线性表，严格遵循后进先出（LIFO）原则。',
        },
        {
          title: '典型应用场景',
          content: '函数嵌套调用栈、编辑器撤销（Undo）操作、括号匹配与表达式求值等均依赖栈保存最近状态。',
        },
        {
          title: '空栈与满栈边界',
          content: '对空栈执行出栈会触发下溢（Underflow）；向固定容量的满栈继续压栈会触发上溢（Overflow）。',
        },
      ],
      trap: '判断合法出栈序列时，若较大元素先出栈，比它小且尚未出栈的元素必须按逆序出栈（如 1,2,3 进栈不可能得到 3,1,2）。',
      code: 'push(3); push(5); push(8);\npop(); // 弹出 8，栈顶变为 5',
      refs: ['P12', 'P15', 'P18', 'P20'],
    },
    {
      section: '队列与典型应用',
      keywords: [{"term":"先进先出","kind":"concept"},{"term":"广度优先搜索","kind":"focus"},{"term":"取余运算","kind":"trap"}],
      summary: '理解先进先出（FIFO）规则、循环队列取余运算、链式队列与广度优先搜索（BFS）。',
      topics: [
        {
          title: '普通队列与循环队列',
          content: '普通队列从队尾入队、队首出队。数组实现循环队列时，常用 (i + 1) % n 使下标从末尾安全回到开头。',
        },
        {
          title: '链式队列与 BFS',
          content: '链式队列通过指针动态增删结点，不受固定容量限制；图的广度优先搜索（BFS）利用队列按层遍历结点。',
        },
      ],
      trap: '普通队列是在队尾插入、队首删除，切勿与栈或双端队列混淆。',
      code: 'nextIndex = (front + 1) % capacity;',
      refs: ['P13', 'P14', 'P16', 'P21', 'P24'],
    },
    {
      section: '综合对比与进阶',
      keywords: [{"term":"双端队列","kind":"concept"},{"term":"时间复杂度","kind":"focus"},{"term":"删除顺序","kind":"trap"}],
      summary: '对比栈与队列的删除顺序、链栈时间复杂度以及双端队列（Deque）特性。',
      topics: [
        {
          title: '栈 vs 队列核心对比',
          content: '栈删除最近加入的元素（栈顶）；普通队列删除最早加入的元素（队首）。',
        },
        {
          title: '链栈效率与双端队列',
          content: '带栈顶指针的链栈出栈仅需更新指针，时间复杂度为 O(1)；双端队列允许在队首和队尾两端同时插入和删除。',
        },
      ],
      trap: '链栈出栈是 O(1) 而非 O(n)，因为直接操作栈顶指针无需遍历链表。',
      refs: ['P17', 'P23', 'P25'],
    },
  ]
  return {
    id: 'sample',
    name: '数据结构 · 栈与队列',
    file: '数据结构 第三章.pptx',
    questions,
    pages,
    notes,
    entries: {},
    index: 0,
    review: [],
  }
}

export function initialData(): Data {
  return {
    banks: [example()],
    active: 'sample',
    persona: '用简单的中文分步讲解，指出容易混淆的地方。',
    memory: '',
    remember: false,
  }
}
