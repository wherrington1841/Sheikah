import React from 'react'
import TodoItem from './TodoItem'

const DependencyTreeItem = ({ todo, childrenMap, onToggleComplete, onEdit, completingTodoIds }) => {
  const children = childrenMap[todo.id] || []
  return (
    <div className="space-y-2">
      <TodoItem
        todo={todo}
        onToggleComplete={onToggleComplete}
        onEdit={onEdit}
        isCompleting={completingTodoIds ? completingTodoIds.has(todo.id) : false}
      />
      {children.length > 0 && (
        <div className="pl-6 border-l-2 border-slate-200/80 dark:border-slate-700/80 ml-4 space-y-3 mt-2">
          {children.map(child => (
            <DependencyTreeItem
              key={child.id}
              todo={child}
              childrenMap={childrenMap}
              onToggleComplete={onToggleComplete}
              onEdit={onEdit}
              completingTodoIds={completingTodoIds}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export default DependencyTreeItem
