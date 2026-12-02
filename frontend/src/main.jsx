import { React } from 'react'
import { BrowserRouter } from 'react-router-dom'
import ReactDom from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { Provider } from 'react-redux'
import { store } from './redux/store.js'

ReactDom.createRoot(document.getElementById('root')).render(
    <BrowserRouter>
    <Provider store={store}>
          <App />
    </Provider>
  
    </BrowserRouter>
)
