import type { StudioOperation, StudioSession } from '@core/entities/studio'
import { element, get } from '@presentation/studio/client/dom'

export function initializeCommands(session: StudioSession, select: (operation: StudioOperation) => void, run: () => void): void {
  const dialog = get<HTMLDialogElement>('#command-dialog')
  const search = get<HTMLInputElement>('#command-search')
  const commands = [
    ...session.operations.map((operation) => ({
      title: operation.title,
      detail: operation.description,
      action: () => select(operation.id),
    })),
    { title: 'Run current operation', detail: 'Ctrl / ⌘ Enter', action: run },
    {
      title: 'Focus source editor',
      detail: 'Open the standalone TSX editor',
      action: () => {
        select('compile')
        get('#source').focus()
      },
    },
    { title: 'Clear run history', detail: 'Remove session results and baseline', action: () => get('#clear-history').click() },
  ]
  let active = 0
  const render = () => {
    const matches = commands.filter((command) => `${command.title} ${command.detail}`.toLowerCase().includes(search.value.toLowerCase()))
    active = Math.max(0, Math.min(active, matches.length - 1))
    get('#command-list').replaceChildren(
      ...matches.map((command, index) => {
        const button = element('button', '', `command-item${index === active ? ' is-active' : ''}`)
        button.append(element('strong', command.title), element('small', command.detail))
        button.addEventListener('click', () => {
          dialog.close()
          command.action()
        })
        return button
      }),
    )
    if (!matches.length) get('#command-list').append(element('p', 'No matching commands.', 'section-note'))
  }
  const open = () => {
    if (dialog.open) return
    search.value = ''
    active = 0
    render()
    dialog.showModal()
    search.focus()
  }
  get('#open-commands').addEventListener('click', open)
  get('#close-commands').addEventListener('click', () => dialog.close())
  search.addEventListener('input', () => {
    active = 0
    render()
  })
  search.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      active += event.key === 'ArrowDown' ? 1 : -1
      render()
      document.querySelector('#command-list .is-active')?.scrollIntoView({ block: 'nearest' })
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      document.querySelector<HTMLButtonElement>('#command-list .is-active')?.click()
    }
  })
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      open()
    }
  })
}
