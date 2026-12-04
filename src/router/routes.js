
const routes = [
  {
    path: '/',
    component: () => import('layouts/MainLayout.vue'),
    children: [
      { path: '', component: () => import('pages/Index.vue') },
      { path: 'niver', component: () => import('pages/Niver.vue') },
      { path: 'avisos', component: () => import('pages/Avisos.vue') },
      { path: 'central', component: () => import('pages/CentralAvisos.vue') }
    ]
  },

  // Always leave this as last one,
  // but you can also remove it
  {
    path: '/:catchAll(.*)*',
    component: () => import('pages/Error404.vue')
  }
]

export default routes
