import type { ComponentProps } from "react";

// Pons (PONS) logo, from DefiLlama icons
// (https://github.com/DefiLlama/icons),
// assets/protocols/pons.jpg, scaled to 128px and clipped to a circle.
// No vector original is available, so the bitmap is embedded in the SVG.
const PONS_LOGO =
  "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAQDAwQDAwQEBAQFBQQFBwsHBwYGBw4KCggLEA4RERAOEA8SFBoWEhMYEw8QFh8XGBsbHR0dERYgIh8cIhocHRz/2wBDAQUFBQcGBw0HBw0cEhASHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBz/wAARCACAAIADASIAAhEBAxEB/8QAGwABAAMBAQEBAAAAAAAAAAAAAAUGBwQIAQP/xAA1EAABAwMDAQUECQUAAAAAAAAAAQIEAwURBhIhEwcxQVFhFYGR0RQWIiMyQnGxwTNEUpOj/8QAGAEBAQEBAQAAAAAAAAAAAAAAAAECAwT/xAAcEQEBAQEAAwEBAAAAAAAAAAAAARECAxMhYRL/2gAMAwEAAhEDEQA/APfwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8K8yPFRFr16VJF7uo9G5+JwrqixtXC3m3IvrKZ8wJUEN9bdPouPblsz5fS6fzJGPOiy0zHk0ayYz929HcefAHQAAAAAAAAAAAAAEDqKfKRiwrdXZRmOZvdVVu7pMzjKJ3ZXnGc93cvCLPFNp0kXVd7qrlVVKDMr5NZux8SVK47VpG2WlzpUxyzLpWTNSTITqVF9Ny5x+hIui2ly/bi03Y86bfkQ8u4L1X5XxORbiqLw4mpsWT6PZ0/sY/HnRZ8jknaesV5fSf0lizaP9GVHctOpSXzRU/buIF9yXzPzbd0pO3vfhjeVUmmrbo+93GtVm2e+NppdYKora1P8Mqiq4bVRPBcoqKngqepbDONOXZtzvtvrbfvXvkU93js2Ndt+KIaOa5qygAKoAAAAAAAAUt0hV1JeWdyU1pp+uaaqXQoMpejqO/OXud0l/5Kn8EqVU5s9ErVEVfEj6k/nvIidPzIqc9ynA6Z6nPXPU9UuXgioRsu4KrVy5SMfKcqcHLVe56eJNTWk9mdbrXW35XnqV1T/WhtBivZpCq0LnZqq/geklfftbj9jajfjuxrx3YAA26AAAAAAAABl9zkK3VGpW54b0fdmi41Ax2/yenq/Vbf8Wx1+NF5npnplkuYqyKnPG5SascKDLa+tcJjIsduURzlxucjVdjK8Jw1VyvCYM+mXTEmpz+Ykochbp7Gj716ftaH1W54cxarUVFTxQ5WuNq6xKCSJTqa6M1YsdF+xJZF3U6ieDkyiLj3E1Ls7ItJKkTSGpp1XGUpLRZTRV8lc53BvSJ+59wnkb9f66ev9Zf2dWLUde51L1qCK210abdkK1se13SRUwrnKnjjjnnjPHcagAb5mTG+ef5mAAKoAAAAAAAAeeNa3tkXtT1NaKjtteVBjSqCL+djWqx2P0c9PiehzLu1Tsnp62uFnv8ABf0b/Z1XpP3bUq01/FTVfXK9/HPJnqfGep8+PJFxlPbMqt5RUcpcuzmPWmzKdVG5p0ZUeovurM5LjqfsmqVKbptCyXx0x+d8enQYqbvRUfjkmOyzQt+k1YizLHP09DoVFWQkt9NXymI5HNajW528tRVXPkngcctuOGW3HoxP5PoB6HpAAAAAAAAAAAAAAAAMDGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//Z";

export function PonsIcon(props: ComponentProps<"svg">) {
  return (
    <svg viewBox="0 0 24 24" width="64" height="64" fill="none" {...props}>
      <defs>
        <clipPath id="pons-clip">
          <circle cx="12" cy="12" r="12" />
        </clipPath>
      </defs>
      <image
        href={PONS_LOGO}
        width="24"
        height="24"
        clipPath="url(#pons-clip)"
      />
    </svg>
  );
}
