# std

The preinstalled ROL plugin: basic value types, free layout, routes and a card view.

Its findings and explanations are message keys with parameters; the templates are in `messages/`.

## Value types

An attribute gets a type by the reference `std@1.0/<name>`. Each type understands `params: { required: true }`: without a value or with an empty value the attribute gets a finding. Without `required` an unfilled value fits. An unknown key in `params` or an invalid value of it is a finding on every value of the attribute.

```yaml
attributes:
  - name: Port
    type: { use: std@1.0/integer, params: { required: true } }
```

### string

Any single value, including a number without quotes. A list and a map do not fit.

### integer

A whole number: `0`, `42`, `-7`.

### number

A number with a dot before the fraction: `-3.5`, `1.10`.

### boolean

`true` or `false`.

### date

A date as `YYYY-MM-DD` that exists in the calendar: `2028-02-29`.

### choice

One value from the `values` list, case-sensitive.

```yaml
type: { use: std@1.0/choice, params: { values: [dev, prod] } }
```

## Layouts

### free

Given places `place: { x, y }` do not move. Objects without a place are put in layers in the order of the ends of the links; a cycle is broken at the last link. Objects without links are put in a grid below the layers; with `params: { auto: grid }` all of them go into a grid. Occupied places are avoided.

The width is the author's `size`, without it the one from the description, otherwise 160; the height likewise, without a description 64. Neither is less than the content needs. The numbers of `place` are any finite ones, the numbers of `size` any finite ones above zero, with no limit: the box is not smaller than the given one. What does not fit is not understood: a warning and the default place or size.

```yaml
layout: { use: std@1.0/free, params: { auto: grid } }
```

## Routes

Relations of one pair go side by side, a Relation with itself is a loop. Bend points are passed in order.

### straight

Straight segments between the points.

### orthogonal

Segments at right angles.

### avoid

At right angles around foreign elements; the containers of the ends are not obstacles. If no detour is found within the allotted number of steps, the line goes as `orthogonal`.

```yaml
route: std@1.0/avoid
```

## Views

### card

The instance name and the description name. Attribute values are not shown. Long text wraps, and the card grows downwards. It has no settings and no `params`.

```yaml
view: std@1.0/card
```
