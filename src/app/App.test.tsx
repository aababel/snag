import { render, screen } from '@testing-library/react'
import { App } from './App'

describe('App', () => {
  it('shows the Snag name and tagline', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Snag' })).toBeInTheDocument()
    expect(screen.getByText('Know when to snag it.')).toBeInTheDocument()
  })
})
