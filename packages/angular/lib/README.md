# @kanoza/image-library-angular

Angular (19+) standalone component for [`@kanoza/image-library`](../../core). Inputs are signal inputs written to the element as properties; every event is an output.

```bash
npm i @kanoza/image-library-angular bootstrap
```

Add Bootstrap's CSS and `@kanoza/image-library/image-library.css` to the `styles` of your `angular.json`, then:

```ts
import { KanozaImageLibraryComponent } from '@kanoza/image-library-angular';

@Component({
  standalone: true,
  imports: [KanozaImageLibraryComponent],
  template: `<kz-image-library source="http" endpoint="/api/images" [pageSize]="24" (kanozaSelect)="onSelect($event.detail.item)" />`,
})
export class GalleryComponent {}
```

Outputs: `kanozaReady`, `kanozaSelect`, `kanozaOpen`, `kanozaPageChange`, `kanozaFolderChange`, `kanozaError`. Props and methods: [API reference](../../../docs/API.md). Sample app: [apps/demo-angular](../../../apps/demo-angular).
