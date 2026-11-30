import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import GlideSelect from '../assets/components/ui/ReactBits/GlideSelect'

const options = [
  { value: 'png', label: 'PNG', tag: 'Lossless' },
  { value: 'jpg', label: 'JPG', tag: 'Smallest' },
  { value: 'webp', label: 'WebP', disabled: true },
]

describe('GlideSelect', () => {
  it('uses the VillaCorz light theme by default', () => {
    render(<GlideSelect ariaLabel="Format" options={options} />)

    const trigger = screen.getByRole('combobox', { name: 'Format' })
    const root = trigger.closest('.glide-select') as HTMLElement

    expect(root).toHaveStyle({
      '--gs-accent': '#006dfc',
      '--gs-surface': '#ffffff',
      '--gs-highlight': 'rgba(0, 109, 252, 0.1)',
      '--gs-text': '#0f172a',
    })
  })

  it('opens the list and selects with the keyboard', () => {
    const onChange = vi.fn()
    render(<GlideSelect ariaLabel="Export format" options={options} onChange={onChange} />)

    const trigger = screen.getByRole('combobox', { name: 'Export format' })
    expect(trigger).toHaveTextContent('Select…')

    fireEvent.pointerDown(trigger, { button: 0 })
    expect(screen.getByRole('listbox', { name: 'Export format' })).toBeInTheDocument()
    expect(screen.getByText('Lossless')).toBeInTheDocument()

    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'Enter' })

    expect(onChange).toHaveBeenCalledWith('jpg', expect.objectContaining({ value: 'jpg' }))
    expect(trigger).toHaveTextContent('JPG')
  })

  it('keeps a controlled value until the parent changes it', () => {
    const onChange = vi.fn()
    render(<GlideSelect ariaLabel="Format" value="png" options={options} onChange={onChange} />)

    const trigger = screen.getByRole('combobox', { name: 'Format' })
    expect(trigger).toHaveTextContent('PNG')

    fireEvent.pointerDown(trigger, { button: 0 })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'Enter' })

    expect(onChange).toHaveBeenCalledOnce()
    expect(trigger).toHaveTextContent('PNG')
  })

  it('skips disabled options during keyboard navigation', () => {
    const onChange = vi.fn()
    render(
      <GlideSelect
        ariaLabel="Format"
        options={[{ value: 'locked', label: 'Locked', disabled: true }, { value: 'open', label: 'Open' }]}
        onChange={onChange}
        showTags={false}
      />,
    )

    const trigger = screen.getByRole('combobox', { name: 'Format' })
    fireEvent.pointerDown(trigger, { button: 0 })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    fireEvent.keyDown(trigger, { key: 'Enter' })

    expect(onChange).toHaveBeenCalledWith('open', expect.objectContaining({ value: 'open' }))
  })

  it('closes on Escape', () => {
    render(<GlideSelect ariaLabel="Format" options={options} />)

    const trigger = screen.getByRole('combobox', { name: 'Format' })
    fireEvent.pointerDown(trigger, { button: 0 })
    expect(screen.queryByRole('listbox')).not.toBeNull()

    fireEvent.keyDown(trigger, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('ignores interaction when disabled', () => {
    render(<GlideSelect ariaLabel="Format" options={options} disabled />)

    const trigger = screen.getByRole('combobox', { name: 'Format' })
    expect(trigger).toBeDisabled()

    fireEvent.pointerDown(trigger, { button: 0 })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })

    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('ports the menu to the body so overlays cannot clip it', () => {
    render(<GlideSelect ariaLabel="Format" options={options} />)

    const trigger = screen.getByRole('combobox', { name: 'Format' })
    fireEvent.pointerDown(trigger, { button: 0 })

    const menu = screen.getByRole('listbox', { name: 'Format' }).closest('.glide-select__menu') as HTMLElement
    expect(menu.parentElement).toBe(document.body)
    expect(menu).toHaveStyle({ position: 'fixed' })
    expect(Number(menu.style.zIndex)).toBeGreaterThanOrEqual(2147483000)
  })

  it('clamps the menu inside a narrow viewport', () => {
    const originalWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { value: 320, configurable: true })

    try {
      render(<GlideSelect ariaLabel="Format" options={options} menuWidth={400} />)

      const trigger = screen.getByRole('combobox', { name: 'Format' })
      const rect = {
        top: 12,
        left: 250,
        right: 310,
        bottom: 44,
        width: 60,
        height: 32,
        x: 250,
        y: 12,
        toJSON: () => ({}),
      } as DOMRect
      const rectSpy = vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(rect)

      fireEvent.pointerDown(trigger, { button: 0 })

      const menu = screen.getByRole('listbox', { name: 'Format' }).closest('.glide-select__menu') as HTMLElement
      expect(menu.style.width).toBe('304px')
      expect(menu.style.left).toBe('8px')

      rectSpy.mockRestore()
    } finally {
      Object.defineProperty(window, 'innerWidth', { value: originalWidth, configurable: true })
    }
  })
})
