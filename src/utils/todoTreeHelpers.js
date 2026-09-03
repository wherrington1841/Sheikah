export const buildDependencyTrees = (list) => {
  const inChainIds = new Set()
  list.forEach(t => {
    if (t.depends_on_id) {
      inChainIds.add(t.id)
      inChainIds.add(t.depends_on_id)
    }
  })

  const chainTasks = list.filter(t => inChainIds.has(t.id))

  const childrenMap = {}
  chainTasks.forEach(t => {
    if (t.depends_on_id) {
      if (!childrenMap[t.depends_on_id]) {
        childrenMap[t.depends_on_id] = []
      }
      childrenMap[t.depends_on_id].push(t)
    }
  })

  const roots = chainTasks.filter(t => {
    return !t.depends_on_id || !chainTasks.some(parent => parent.id === t.depends_on_id)
  })

  return { roots, childrenMap }
}
