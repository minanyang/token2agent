---
# Generated from src/content/docs/guide/math-refresher.md by scripts/zh-cn.mjs. Do not edit.
title: 数学补给
head:
  - tag: title
    content: 本路线的数学补给：softmax、标准误等六个工具｜Token2Agent
description: 这份路线用到的六个数学与统计工具速查：连锁律、softmax、对数图、标准误、bootstrap 信赖区间、cosine 相似度，各附一个能手算的小例子。
sidebar:
  order: 4
---

忘记某个数学或统计工具时，可以回来查这一页。每节先说明直觉，再用能以计算机验算的小例子示范，最后列出会用到的章节。看懂例子，就能继续读对应内容。

## 连锁律与 backprop

**直觉**：如果 y 依赖 u、u 又依赖 x，那 x 动一点点时，y 变化的倍率等于「u 对 x 的倍率」乘上「y 对 u 的倍率」：dy/dx = dy/du · du/dx。

**例子**：y = (2x + 1)²，在 x = 1。令 u = 2x + 1 = 3，则 y = u² = 9。局部导数 dy/du = 2u = 6，du/dx = 2，所以 dy/dx = 6 × 2 = 12。用数值验算：x 取 1.001 与 0.999，y 分别是 9.012004 与 8.988004，差 0.024 ÷ 0.002 = 12。

**为什么 backprop 就是它**：模型是一张由加、乘、tanh 等小运算组成的计算图。每个运算只需要知道自己的局部导数；backprop 从 loss 出发，沿着图反向把「上游传来的梯度 × 局部导数」一路乘下去，就得到 loss 对每个参数的梯度。唯一要额外记住的规则：一个值被用了两次时，两条路径传回来的梯度要**相加**。例如 f = x · x，两条路径各贡献 x，所以 df/dx = x + x = 2x。上面那种「加减一点点再相除」的数值验算，就是 S1 神经网络基础必做题的梯度检查。

**用在**：[S1 神经网络基础](/zh-cn/stages/s01-neural-networks/)（autograd、梯度检查）、[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)（看懂 Transformer 的训练）。

## Logits、softmax 与 temperature

**直觉**：模型最后一层对词汇表里的每个 token 各输出一个分数，叫 logit，可以是任何实数。Softmax 把这些分数变成加总为 1 的概率：每个分数取 exp，再除以总和。分数差 1，概率就差 e ≈ 2.72 倍。

**例子**：三个 token 的 logits 是 [2, 1, 0]。exp 之后是 [7.389, 2.718, 1]，总和 11.107，所以概率是 [0.665, 0.245, 0.090]。

**Temperature** 是在 softmax 之前把 logits 除以 T：

| T | logits ÷ T | 概率 |
|---|---|---|
| 0.5 | [4, 2, 0] | [0.867, 0.117, 0.016] |
| 1 | [2, 1, 0] | [0.665, 0.245, 0.090] |
| 2 | [1, 0.5, 0] | [0.506, 0.307, 0.186] |

T 越小分布越尖（趋近 0 时就是永远挑第一名，等于 greedy），T 越大分布越平。

**两个实践细节**：
- 算 exp 之前先把每个 logit 减去最大值，结果不变，但可以避免 T 很小时 exp 溢出。
- 训练用的 cross-entropy loss 就是 −ln(正确 token 的概率)。上例若正确答案是第一个 token，loss = −ln 0.665 ≈ 0.41。对 27 个字符完全平均乱猜时，每个概率是 1/27，loss = ln 27 ≈ 3.30，这就是 S1 神经网络基础说的「初始 loss 应接近的值」。API 返回的 logprobs 也就是这里的 ln(概率)。

API 的 `temperature` 参数就是这个 T，但部分 API 已不接受这些参数（例如 Claude 带 `temperature` 会回 400，见 [S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/#sampling-参数的限制)）；需要调 T 的练习请用本地模型（Ollama、llama.cpp）。

**用在**：[S1 神经网络基础](/zh-cn/stages/s01-neural-networks/)（cross-entropy、perplexity）、[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)（decoding 与 sampling 必做题）、[S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)（抽样多次）、[模型速成](/zh-cn/guide/app-first/)、[S6 LLM API 与应用基本功](/zh-cn/stages/s06-llm-api/)、[S7 Prompt、structured output 与 workflows](/zh-cn/stages/s07-prompting/)、[S8 Evals 方法论](/zh-cn/stages/s08-evals/)（logprobs 与 calibration）。

## 对数尺度与 log–log 图

**直觉**：对数轴上，等距代表「等倍数」，不是「等差」。1 → 10 → 100 → 1000 在轴上间隔相同。

**为什么 scaling 曲线用 log–log 图**：scaling laws 的形式通常是幂次关系 L = a · C^(−b)（L 是 loss，C 是计算量）。两边取对数得到 log L = log a − b · log C，在 log–log 图上就是一条斜率 −b 的直线。所以：
- 看到一条直线，代表「计算量每乘上固定倍数，loss 就乘上固定比例」。
- 斜率越陡，加算力越划算。
- 曲线开始往上弯离直线，通常表示某个资源（数据、模型大小）不够了。

**例子**：若 b = 0.05，计算量乘 10 倍，loss 变成原来的 10^(−0.05) ≈ 0.89 倍，也就是降约 11%。再乘 10 倍（总共 100 倍），又再降约 11%。这就是为什么「再好一点」常常要多花一个数量级的算力。

**Loss 与 perplexity**：perplexity = exp(loss)，所以 loss 的「差」对应 perplexity 的「比」。Loss 从 2.0 降到 1.9，perplexity 从 7.39 降到 6.69。这份路线的 ln 是自然对数，log–log 图用 log10 或 ln 都可以，斜率相同。

**用在**：[S1 神经网络基础](/zh-cn/stages/s01-neural-networks/)（perplexity）、[S3 Pretraining 与 scaling](/zh-cn/stages/s03-pretraining/)（scaling laws、M3 小模型 pretraining 的 log–log 图）。

## 平均、变异数与标准误

**直觉**：在 n 题上测到的分数是估计值，换一批题目就会变。标准误（standard error，SE）用来衡量估计值大概会变动多少。

**公式**：
- 平均 = 总和 ÷ n。
- 变异数 = 每个值与平均之差的平方，再取平均；标准差 = √变异数。除以 n 叫母体标准差，除以 n − 1 叫样本标准差，n 小时两者差很多（只有 2 个值时差 √2 倍），写测试时要说清楚用哪一种。
- 平均的标准误 = 标准差 ÷ √n。通过率 p 这种 0 / 1 分数的标准差是 √(p(1 − p))，所以 SE = √(p(1 − p) / n)。
- 95% 信赖区间大约是「估计值 ± 1.96 × SE」。

**例子**：50 题、通过率 0.8。SE = √(0.8 × 0.2 / 50) = √0.0032 ≈ 0.057，95% 信赖区间约 ±11 个百分点，也就是 69%–91%。题数变 4 倍（200 题），SE 才减半（约 ±5.5 个百分点）。所以想看出几个百分点的差异，通常需要数百题。

题数少、或通过率接近 0% 或 100% 时，± 1.96 × SE 这个近似会失准（区间偏窄，甚至超出 100%），改用[下一节](#bootstrap-信赖区间)提到的 Wilson 区间；同一个例子的 Wilson 区间约 67%–89%。

**用在**：[S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)（GRPO 的组内标准差、self-consistency 比较）、[S8 Evals 方法论](/zh-cn/stages/s08-evals/)（统计一节）。

## Bootstrap 信赖区间

**直觉**：Bootstrap 把手上的 n 题当成母体，从中重复抽样，用电脑模拟换一批题目后，指标会有多大变动，不必先推导公式。

**做法**：
1. 手上有 n 题，每题一个分数（例如答对 1、答错 0）。
2. 有放回地随机抽 n 题（同一题可能被抽到好几次、有的没抽到），算一次指标。
3. 重复 B 次（1,000–10,000 次）。
4. 把 B 个结果排序，取第 2.5 与第 97.5 百分位，就是 95% 信赖区间。

```text
results = []
repeat B times:
    sample = pick n items from scores, with replacement
    results.append(metric(sample))
sort(results)
ci = (results[0.025 * B], results[0.975 * B])
```

**例子**：50 题答对 40 题（80%），bootstrap 出来的 95% 区间大约落在 68%–90%，和上一节的公式结果相近。公式能算的时候两者会一致；bootstrap 的好处是指标换成中位数延迟、F1、多数决准确率、Recall@k 时一样能用。

比较两版时，要做**配对 bootstrap**。两版跑相同题目，每次重抽题目编号，再计算两版的分数差。这样能抵销题目难度造成的部分变异，让区间窄很多。差值的区间不包含 0，才有把握判定两版有差异。

**什么时候不适用**：
- 题数太少（例如少于 20 题）时，区间不可靠。这时直接说「样本太少」，不要报一个看起来很精确的数字。
- 通过率全对或全错时，每次重抽的结果都一样，区间会缩成一个点，例如 50 题全对得到 [100%, 100%]。真实的通过率仍有不确定性，这时改用 Wilson 区间：50 题全对的 95% 区间约 [92.9%, 100%]。接近全对或全错时（例如 49/50），bootstrap 区间不会缩成一个点，但也偏窄，同样建议用 Wilson 区间。
- 题目之间不独立（例如同一段对话拆成好几题）时，要整组一起抽，不能逐题抽。

**用在**：[S4 Post-training 与 reasoning](/zh-cn/stages/s04-post-training/)（N = 1 vs N = 8 的比较）、[S8 Evals 方法论](/zh-cn/stages/s08-evals/)（judge 通过率）、[S9 检索与 RAG](/zh-cn/stages/s09-rag/)（Recall@k）、[S14 Agent evals、数据与优化](/zh-cn/stages/s14-agent-evals/)、[S18 部署与架构](/zh-cn/stages/s18-deployment/)。

## 内积与 cosine 相似度

**直觉**：两个向量的内积（dot product）是对应位置相乘再加总，方向越一致、长度越长，内积越大。Cosine 相似度把长度除掉，只看方向：1 是同方向，0 是无关（垂直），−1 是相反。

**公式**：a · b = Σ aᵢbᵢ；cos(a, b) = (a · b) ÷ (|a| × |b|)，其中 |a| = √(a · a)。

**例子**：a = [1, 2, 0]，b = [2, 1, 1]。内积 = 2 + 2 + 0 = 4；|a| = √5 ≈ 2.236，|b| = √6 ≈ 2.449；cosine = 4 ÷ 5.477 ≈ 0.73。

**在路线上的两个用法**：
- **Attention**：用 query 和每个 key 的内积当相似度分数（再除以 √维度，避免数值太大让 softmax 过尖），经过 softmax 变成权重。
- **Embedding 检索**：查询与段落各转成向量，用 cosine 相似度排序。向量先正则化成长度 1 的话，cosine 就等于内积，很多向量数据库因此直接用内积。

Cosine 的绝对数值依 embedding 模型而异。「0.8 算相似」这类阈值不能跨模型沿用，要先看自己数据的分布。

**用在**：[S2 Transformer 与 decoding](/zh-cn/stages/s02-transformer/)（self-attention）、[S9 检索与 RAG](/zh-cn/stages/s09-rag/)（dense retrieval）、[S13 Memory 与个性化](/zh-cn/stages/s13-memory/)（记忆检索）。
